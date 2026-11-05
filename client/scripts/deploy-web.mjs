#!/usr/bin/env node
/**
 * Despliegue de la web de Pippop (sprint 43, T1): construye el cliente, publica los assets, los sube
 * a la VPS con `rsync` sobre SSH y recarga Caddy. Desde `client/`:
 *
 *   PIPPOP_DEPLOY_HOST=pippop@vps \
 *   PIPPOP_KOFI_URL=https://ko-fi.com/covaga/shop PIPPOP_TURNSTILE_SITEKEY=0x... \
 *   node scripts/deploy-web.mjs [--dry-run] [--skip-build] [--skip-publish] [--skip-assets] [--skip-web] [--prune]
 *
 * Orden, pensado para que una pestaña abierta nunca vea una página que apunte a algo que aún no está:
 *
 *   1. `pnpm build:web` (hereda `PIPPOP_KOFI_URL`, `PIPPOP_TURNSTILE_SITEKEY`, `PIPPOP_GATEWAY`...).
 *   2. `pnpm pipeline web-publish` (incremental): `assets-out/` pasa a `assets-web/`.
 *   3. Assets: los objetos por hash (`_o/`, `_shards/`) y el árbol de rutas, con `rsync -aH` (los enlaces
 *      duros se suben una sola vez); `_index.json` el último de los assets.
 *   4. Web: `app/` (nombres con hash), las páginas legales, `sw.js`; después `index.html` y, el último de
 *      todo, `version.json`. El aviso «hay una versión nueva» no sale hasta que `version.json` cambia, es
 *      decir, cuando ya está todo lo demás.
 *   5. `docker compose --profile tls exec caddy caddy reload` por SSH.
 *
 * Nada se borra del destino salvo con `--prune` (solo la web: los `app/*.js` viejos). Los assets viejos se
 * quedan para las pestañas que aún usan el índice anterior (`web-publish` los conserva en el origen).
 *
 * Variables (todas con valor por defecto menos el host):
 *   PIPPOP_DEPLOY_HOST        `usuario@host` de la VPS, o `local:` para desplegar en carpetas de este equipo
 *                             (sin SSH ni recarga de Caddy: para probar el script).
 *   PIPPOP_DEPLOY_WEB_DIR     carpeta de la web en la VPS = `PIPPOP_WEB_DIR` del compose (/home/pippop/web).
 *   PIPPOP_DEPLOY_ASSETS_DIR  carpeta de assets en la VPS = `PIPPOP_ASSETS_DIR` del compose (/home/pippop/assets).
 *   PIPPOP_DEPLOY_SERVER_DIR  carpeta `server/` en la VPS, donde está el compose (/home/pippop/pippop/server).
 *   PIPPOP_DEPLOY_SSH         orden de SSH (por defecto `ssh`; por ejemplo `ssh -p 2222 -i ~/.ssh/pippop`).
 *   PIPPOP_DEPLOY_DOCKER      `docker compose` en la VPS (por defecto `docker compose`).
 *
 * Por qué Node y no un `.sh`: el resto de herramientas del cliente son `.mjs` (Node 24 ya es requisito, la
 * guía de `server/docs/vps.md` solo lleva scripts de servidor en bash) y así no se duplican las rutas ni los
 * comandos de `pnpm`. Requiere `rsync` en este equipo (en Windows, desde WSL).
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(here, "..");
const webDist = path.join(clientRoot, "apps/web/dist");
const assetsWeb = path.join(clientRoot, "assets-web");

const FLAGS = new Set([
  "--dry-run",
  "--skip-build",
  "--skip-publish",
  "--skip-assets",
  "--skip-web",
  "--prune",
  "--help",
]);

/** Opciones desde `argv` y `env`; lanza con un mensaje claro si falta algo. */
function parseArgs(argv, env) {
  const flags = new Set();
  for (const arg of argv) {
    if (!FLAGS.has(arg)) throw new Error(`opción desconocida: ${arg}`);
    flags.add(arg);
  }
  const host = env.PIPPOP_DEPLOY_HOST ?? "";
  const local = host === "local:";
  if (!flags.has("--help") && host === "") {
    throw new Error(
      "falta PIPPOP_DEPLOY_HOST (por ejemplo pippop@vps, o local: para probar en carpetas locales)",
    );
  }
  const dir = (name, fallback) => env[name] || fallback;
  return {
    help: flags.has("--help"),
    dryRun: flags.has("--dry-run"),
    skipBuild: flags.has("--skip-build"),
    skipPublish: flags.has("--skip-publish"),
    skipAssets: flags.has("--skip-assets"),
    skipWeb: flags.has("--skip-web"),
    prune: flags.has("--prune"),
    host,
    local,
    webDir: dir("PIPPOP_DEPLOY_WEB_DIR", "/home/pippop/web"),
    assetsDir: dir("PIPPOP_DEPLOY_ASSETS_DIR", "/home/pippop/assets"),
    serverDir: dir("PIPPOP_DEPLOY_SERVER_DIR", "/home/pippop/pippop/server"),
    ssh: dir("PIPPOP_DEPLOY_SSH", "ssh"),
    docker: dir("PIPPOP_DEPLOY_DOCKER", "docker compose"),
  };
}

/** `usuario@host:ruta/` para SSH; la ruta tal cual para `local:`. Siempre con barra final. */
function destination(opts, dir) {
  const withSlash = dir.endsWith("/") ? dir : `${dir}/`;
  return opts.local ? withSlash : `${opts.host}:${withSlash}`;
}

/**
 * Los pasos del despliegue como lista de órdenes `{ title, cmd, args, note? }`, sin ejecutar nada.
 * `--dry-run` los enseña.
 */
function plan(opts) {
  const steps = [];
  const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
  const rsync = (src, dst, extra) => [
    "-aH",
    "--human-readable",
    process.stdout.isTTY ? "--info=stats1,progress2" : "--info=stats1",
    ...(opts.local ? ["--mkpath"] : ["-e", opts.ssh]),
    ...extra,
    src,
    dst,
  ];
  if (!opts.skipBuild && !opts.skipWeb) {
    steps.push({
      title: "Construir la web",
      cmd: pnpm,
      args: ["build:web"],
    });
  }
  if (!opts.skipPublish && !opts.skipAssets) {
    steps.push({
      title: "Publicar los assets (assets-out a assets-web)",
      cmd: pnpm,
      args: ["pipeline", "web-publish"],
    });
  }
  if (!opts.skipAssets) {
    const dst = destination(opts, opts.assetsDir);
    steps.push({
      title: "Subir los assets: objetos por hash y árbol de rutas",
      cmd: "rsync",
      args: rsync(`${assetsWeb}/`, dst, [
        "--exclude=/_index.json",
        "--exclude=/_index.prev.json",
      ]),
      rsync: true,
    });
    steps.push({
      title: "Subir el índice de assets (el último de los assets)",
      cmd: "rsync",
      args: rsync(`${assetsWeb}/_index.json`, dst, []),
      rsync: true,
    });
  }
  if (!opts.skipWeb) {
    const dst = destination(opts, opts.webDir);
    steps.push({
      title: "Subir la web: app/ con hash, páginas legales y sw.js",
      cmd: "rsync",
      args: rsync(`${webDist}/`, dst, [
        "--exclude=/index.html",
        "--exclude=/version.json",
        ...(opts.prune ? ["--delete"] : []),
      ]),
      rsync: true,
    });
    steps.push({
      title: "Subir index.html",
      cmd: "rsync",
      args: rsync(`${webDist}/index.html`, dst, []),
      rsync: true,
    });
    steps.push({
      title: "Subir version.json (lo último: da el aviso de versión nueva)",
      cmd: "rsync",
      args: rsync(`${webDist}/version.json`, dst, []),
      rsync: true,
    });
  }
  if (!opts.local) {
    steps.push({
      title: "Recargar Caddy",
      cmd: opts.ssh.split(/\s+/)[0],
      args: [
        ...opts.ssh.split(/\s+/).slice(1),
        opts.host,
        `cd ${shellQuote(opts.serverDir)} && ${opts.docker} --profile tls exec caddy caddy reload --config /etc/caddy/Caddyfile`,
      ],
      remote: true,
    });
  }
  return steps;
}

function shellQuote(value) {
  return /^[A-Za-z0-9_@%+=:,./~-]+$/.test(value)
    ? value
    : `'${value.replaceAll("'", "'\\''")}'`;
}

function show(cmd, args) {
  return [cmd, ...args].map(shellQuote).join(" ");
}

function run(step) {
  console.log(`\n== ${step.title}\n$ ${show(step.cmd, step.args)}`);
  const res = spawnSync(step.cmd, step.args, {
    cwd: clientRoot,
    stdio: "inherit",
  });
  if (res.error?.code === "ENOENT") {
    throw new Error(`no se encuentra «${step.cmd}» en este equipo`);
  }
  if (res.status !== 0) {
    throw new Error(`«${step.title}» ha fallado (código ${res.status})`);
  }
}

function warnMissingEnv(env) {
  for (const name of ["PIPPOP_KOFI_URL", "PIPPOP_TURNSTILE_SITEKEY"]) {
    if (!env[name]) {
      console.warn(
        `aviso: ${name} está vacía; el build saldrá sin ${name === "PIPPOP_KOFI_URL" ? "el botón «Apoyar» de servidores" : "captcha en el registro"}.`,
      );
    }
  }
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2), process.env);
  } catch (err) {
    console.error(`deploy-web: ${err.message}`);
    process.exit(2);
  }
  if (opts.help) {
    console.log(
      fs
        .readFileSync(fileURLToPath(import.meta.url), "utf8")
        .split("*/")[0]
        .replace(/^#!.*\n\/\*\*\n/, "")
        .replace(/^ \* ?/gm, ""),
    );
    return;
  }
  const steps = plan(opts);
  console.log(
    `Destino: ${opts.local ? "carpetas locales" : opts.host}\n  web:    ${opts.webDir}\n  assets: ${opts.assetsDir}${opts.dryRun ? "\n(--dry-run: no se construye, no se sube y no se recarga nada)" : ""}`,
  );
  if (!opts.skipBuild && !opts.skipWeb) warnMissingEnv(process.env);
  for (const step of steps) {
    if (!opts.dryRun) {
      run(step);
      continue;
    }
    console.log(`\n== ${step.title}\n$ ${show(step.cmd, step.args)}`);
    // En una prueba en seco, rsync -n enseña qué subiría, si hay con qué compararlo y no hay SSH.
    const source = step.args.at(-2);
    if (step.rsync && opts.local && source && fs.existsSync(source)) {
      const res = spawnSync(
        "rsync",
        ["-n", "--stats", ...step.args.filter((a) => !a.startsWith("--info="))],
        {
          cwd: clientRoot,
          stdio: "inherit",
        },
      );
      if (res.status !== 0) process.exitCode = 1;
    }
  }
  console.log(
    opts.dryRun ? "\nPrueba en seco terminada." : "\nDespliegue terminado.",
  );
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    main();
  } catch (err) {
    console.error(`deploy-web: ${err.message}`);
    process.exit(1);
  }
}

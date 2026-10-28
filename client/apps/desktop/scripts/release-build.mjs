/**
 * `pnpm release:build` (sprint 31, T1): construye los paquetes de la plataforma del sistema.
 *
 *   node apps/desktop/scripts/release-build.mjs [--platform linux|win32|darwin]
 *
 * - Escribe `build/dc-release.json` (`{ baseUrl, signed, packageType }`) antes de cada llamada a
 *   electron-builder; en Linux hace dos (deb y AppImage) porque `packageType` va dentro del
 *   paquete y lo lee el actualizador para elegir entre `auto` y `notify`.
 * - Firma solo con las variables de entorno de electron-builder; sin ellas, construye sin firmar
 *   (macOS con firma ad hoc).
 * - `--version <x.y.z>`: fija la versión del paquete (`-c.extraMetadata.version`); los e2e de
 *   actualización construyen así dos versiones del mismo código.
 * - `--out <dir>`: carpeta de salida en lugar de `dist/` (`-c.directories.output`).
 * - `--only <appimage|deb>` (Linux): omite la otra pasada.
 * - `--e2e`: paquete de pruebas; fija `dcE2E: true` en el `package.json` de
 *   `app.asar` para que `--remote-debugging-port` funcione (los paquetes normales lo rechazan).
 * - `DC_UPDATE_BASE_URL`: base de distribución (`https://`, o `http://127.0.0.1` en pruebas).
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const desktopDir = fileURLToPath(new URL("..", import.meta.url));
const PLACEHOLDER_BASE_URL = "https://updates.demonis.invalid";

const FLAG = { linux: "--linux", win32: "--win", darwin: "--mac" };

/** Plataforma pedida con `--platform <p>` o la del sistema. */
function pickPlatform(argv, systemPlatform) {
  const at = argv.indexOf("--platform");
  const platform = at === -1 ? systemPlatform : argv[at + 1];
  if (!(platform in FLAG)) {
    throw new Error(
      `plataforma no soportada: ${platform} (linux, win32 o darwin)`,
    );
  }
  return platform;
}

/** `true` si hay certificado de firma para la plataforma. */
function isSigned(platform, env) {
  if (platform === "win32")
    return Boolean(env.CSC_LINK && env.CSC_KEY_PASSWORD);
  if (platform === "darwin")
    return Boolean(env.CSC_NAME || (env.CSC_LINK && env.CSC_KEY_PASSWORD));
  return false;
}

/** Base `https://`, o `http://` solo hacia 127.0.0.1 o localhost; sin barra final. */
function normalizeBaseUrl(raw) {
  const url = new URL(raw);
  const local = url.hostname === "127.0.0.1" || url.hostname === "localhost";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) {
    throw new Error(
      `DC_UPDATE_BASE_URL debe ser https:// (o http://localhost): ${raw}`,
    );
  }
  return raw.replace(/\/+$/, "");
}

/** Pasadas de electron-builder: [{ packageType, targets }]. */
function passes(platform) {
  if (platform === "linux") {
    return [
      // El deb va primero: electron-builder escribe `latest-linux.yml` en cada pasada y el que
      // vale para electron-updater es el de la AppImage (la última).
      { packageType: "deb", targets: ["deb"] },
      { packageType: "appimage", targets: ["AppImage"] },
    ];
  }
  return [{ packageType: platform === "win32" ? "nsis" : "mac", targets: [] }];
}

/** Valor de `--<name> <valor>`, o `undefined`. */
function option(argv, name) {
  const at = argv.indexOf(`--${name}`);
  return at === -1 ? undefined : argv[at + 1];
}

function run(command, args, env) {
  const result = spawnSync(command, args, {
    cwd: desktopDir,
    stdio: "inherit",
    env,
    shell: process.platform === "win32",
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function main() {
  const argv = process.argv.slice(2);
  const platform = pickPlatform(argv, process.platform);
  const version = option(argv, "version");
  if (
    version !== undefined &&
    !/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)
  ) {
    throw new Error(`--version no es una versión: ${version}`);
  }
  const only = option(argv, "only");
  const out = option(argv, "out");
  const env = { ...process.env };
  if (!env.DC_UPDATE_BASE_URL) {
    process.stderr.write(
      `DC_UPDATE_BASE_URL sin definir: se usa ${PLACEHOLDER_BASE_URL} (solo para pruebas)\n`,
    );
    env.DC_UPDATE_BASE_URL = PLACEHOLDER_BASE_URL;
  }
  const baseUrl = normalizeBaseUrl(env.DC_UPDATE_BASE_URL);
  env.DC_UPDATE_BASE_URL = baseUrl;
  const signed = isSigned(platform, env);

  mkdirSync(`${desktopDir}build`, { recursive: true });
  const selected = passes(platform).filter(
    (pass) => only === undefined || pass.packageType === only,
  );
  if (selected.length === 0) throw new Error(`--only sin pasada: ${only}`);
  for (const pass of selected) {
    writeFileSync(
      `${desktopDir}build/dc-release.json`,
      `${JSON.stringify({ baseUrl, signed, packageType: pass.packageType }, null, 2)}\n`,
    );
    const args = [
      "electron-builder",
      FLAG[platform],
      ...pass.targets,
      "--publish",
      "never",
    ];
    if (out !== undefined) args.push(`-c.directories.output=${resolve(out)}`);
    if (version !== undefined) args.push(`-c.extraMetadata.version=${version}`);
    if (argv.includes("--e2e")) {
      args.push("-c.extraMetadata.dcE2E=true");
    }
    if (platform === "darwin" && signed) {
      args.push(
        "-c.mac.hardenedRuntime=true",
        "-c.mac.entitlements=build/entitlements.mac.plist",
        "-c.mac.entitlementsInherit=build/entitlements.mac.plist",
      );
      // Con CSC_NAME o CSC_LINK electron-builder elige la identidad solo.
    } else if (platform === "darwin") {
      args.push("-c.mac.identity=-");
    }
    run("pnpm", ["exec", ...args], env);
  }
}

main();

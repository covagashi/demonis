/**
 * Apoyo del e2e de empaquetado (sprint 31, T8): conjunto pequeño de assets de prueba, publicación
 * y servidor local con las órdenes de `tools/release` (se lanzan como procesos; la regla de
 * dependencias impide importar `@dc/release` desde `apps/`).
 */

import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  manifestVersionOf,
  stableStringify,
} from "../../src/main/assets/manifestHash";

const repoRoot = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);
const cli = join(repoRoot, "tools/release/src/cli.ts");
const tsx = join(repoRoot, "node_modules/.bin/tsx");

/** `assets-out` real: de aquí sale el subconjunto que necesita el login (idioma, UI, catálogos). */
const realAssets = join(repoRoot, "assets-out");

/** Rutas reales del subconjunto: lo que la app pide antes de pintar el login. */
const SUBSET_PREFIXES = [
  "data/",
  "lang/es/",
  "ui/",
  "demonis/gladiatrool/",
  "demonis/modern/spells.json",
  "demonis/itemstats-extra.json",
];

interface SampleManifest {
  version: string;
  pipelineVersion: string;
  sources: Record<string, string>;
  files: Record<string, string>;
  scales: number[];
}

export interface Sample {
  dir: string;
  manifest: SampleManifest;
  /** `sha1` distintos (objetos que se descargan). */
  uniqueObjects: number;
  bytes: number;
}

function sha1(data: Buffer): string {
  return createHash("sha1").update(data).digest("hex");
}

function describeSample(dir: string): Sample {
  const manifest = JSON.parse(
    readFileSync(join(dir, "manifest.json"), "utf8"),
  ) as SampleManifest;
  let bytes = 0;
  const seen = new Set<string>();
  for (const [path, sum] of Object.entries(manifest.files)) {
    if (seen.has(sum)) continue;
    seen.add(sum);
    bytes += readFileSync(join(dir, path)).length;
  }
  return { dir, manifest, uniqueObjects: seen.size, bytes };
}

function writeManifest(
  dir: string,
  base: Pick<SampleManifest, "pipelineVersion" | "scales" | "sources">,
  files: Record<string, string>,
): void {
  const manifest: SampleManifest = {
    ...base,
    files,
    version: manifestVersionOf(files),
  };
  writeFileSync(join(dir, "manifest.json"), stableStringify(manifest));
}

/**
 * Versión A: subconjunto real de `assets-out` más seis ficheros propios (`e2e/a0.bin`...). Los
 * ficheros reales no se tocan nunca; las versiones siguientes solo cambian ficheros `e2e/`.
 */
export function createBaseSample(dir: string): Sample {
  const real = JSON.parse(
    readFileSync(join(realAssets, "manifest.json"), "utf8"),
  ) as SampleManifest;
  const files: Record<string, string> = {};
  for (const [path, sum] of Object.entries(real.files)) {
    if (!SUBSET_PREFIXES.some((p) => path.startsWith(p))) continue;
    const target = join(dir, path);
    mkdirSync(dirname(target), { recursive: true });
    cpSync(join(realAssets, path), target);
    files[path] = sum;
  }
  for (let i = 0; i < 6; i++) {
    addFile(dir, files, `e2e/a${i}.bin`, randomBytes(2048 + i));
  }
  writeManifest(dir, real, files);
  return describeSample(dir);
}

function addFile(
  dir: string,
  files: Record<string, string>,
  path: string,
  data: Buffer,
): void {
  const target = join(dir, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, data);
  files[path] = sha1(data);
}

/** Copia `from` en `dir` y aplica `change` a sus ficheros `e2e/`; reescribe el manifiesto. */
export function deriveSample(
  from: Sample,
  dir: string,
  change: (put: (path: string, data: Buffer) => void) => void,
): Sample {
  cpSync(from.dir, dir, { recursive: true });
  const files = { ...from.manifest.files };
  change((path, data) => addFile(dir, files, path, data));
  writeManifest(dir, from.manifest, files);
  return describeSample(dir);
}

/** `release publish`; devuelve la salida. */
export function publish(opts: {
  out: string;
  assets: string;
  app: string;
  minApp?: string;
}): string {
  const result = spawnSync(
    tsx,
    [
      cli,
      "publish",
      "--out",
      opts.out,
      "--assets",
      opts.assets,
      "--app",
      opts.app,
      "--channel",
      "stable",
      "--min-app",
      opts.minApp ?? "0.0.0",
    ],
    { cwd: repoRoot, encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new Error(`release publish falló: ${result.stderr}${result.stdout}`);
  }
  return result.stdout;
}

export interface ServeProcess {
  url: string;
  port: number;
  /** Peticiones por ruta desde que arrancó (`/_stats`). */
  stats(): Promise<Record<string, number>>;
  stop(): Promise<void>;
}

/** `release serve` en `port` con reglas `--fail` y `--slow` opcionales. */
export async function serve(opts: {
  dir: string;
  port: number;
  fail?: string[];
  slow?: number;
}): Promise<ServeProcess> {
  const args = [cli, "serve", "--dir", opts.dir, "--port", String(opts.port)];
  for (const rule of opts.fail ?? []) args.push("--fail", rule);
  if (opts.slow !== undefined) args.push("--slow", String(opts.slow));
  const child = spawn(tsx, args, {
    cwd: repoRoot,
    stdio: ["ignore", "pipe", "pipe"],
    // `tsx` lanza el servidor en un proceso hijo: se mata el grupo entero.
    detached: true,
  });
  let log = "";
  child.stdout.on("data", (d: Buffer) => {
    log += d.toString();
  });
  child.stderr.on("data", (d: Buffer) => {
    log += d.toString();
  });
  const url = `http://127.0.0.1:${opts.port}`;
  const deadline = Date.now() + 30_000;
  for (;;) {
    try {
      if ((await fetch(`${url}/_stats`)).ok) break;
    } catch {
      // aún no escucha
    }
    if (child.exitCode !== null) throw new Error(`serve terminó: ${log}`);
    if (Date.now() > deadline) throw new Error(`serve no arrancó: ${log}`);
    await new Promise((r) => setTimeout(r, 100));
  }
  return {
    url,
    port: opts.port,
    stats: async () =>
      (await (await fetch(`${url}/_stats`)).json()) as Record<string, number>,
    stop: async () => {
      if (child.exitCode !== null) return;
      const gone = new Promise<void>((done) =>
        child.once("exit", () => done()),
      );
      try {
        if (child.pid !== undefined) process.kill(-child.pid, "SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
      await gone;
    },
  };
}

/** Peticiones `GET` de objetos (sin contar las de `range:`) y rutas distintas. */
export function objectRequests(stats: Record<string, number>): {
  total: number;
  paths: string[];
  ranged: number;
} {
  const objects = Object.entries(stats).filter(([path]) =>
    path.startsWith("/assets/objects/"),
  );
  const ranged = Object.entries(stats)
    .filter(([path]) => path.startsWith("range:/assets/objects/"))
    .reduce((sum, [, n]) => sum + n, 0);
  return {
    total: objects.reduce((sum, [, n]) => sum + n, 0),
    paths: objects.map(([path]) => path).sort(),
    ranged,
  };
}

/** Falta `assets-out` real (de donde sale el subconjunto del login). */
export function hasRealAssets(): boolean {
  return existsSync(join(realAssets, "manifest.json"));
}

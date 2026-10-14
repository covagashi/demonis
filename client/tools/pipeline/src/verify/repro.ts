/**
 * Test 9.8 (sprint 10, T3): reproducibilidad. Ejecuta `pnpm pipeline all --skip-verify` dos veces,
 * cada una en un directorio de salida y de caché propios y recién creados (`--out`, `--cache`), y
 * compara los `manifest.json` (sha1 de cada fichero publicado). Cada ejecución es un proceso nuevo:
 * así ninguna caché en memoria puede ocultar un no determinismo.
 *
 * Fuentes de no determinismo ya neutralizadas por las etapas: orden de los workers (los resultados se
 * ordenan), fechas (`manifest.json` y los informes no llevan marcas de tiempo), fuentes del sistema
 * en resvg (desactivadas), orden de las páginas del atlas (por nombre natural) y metadatos de WebP
 * (`sharp` no escribe EXIF ni fecha).
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { ROOT } from "../config";
import type { Manifest } from "../manifest/publish";

const TSX_IMPORT = pathToFileURL(
  createRequire(import.meta.url).resolve("tsx"),
).href;
const CLI = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "cli.ts",
);

export interface ManifestDiff {
  /** ficheros con hash distinto */
  changed: { path: string; a: string; b: string }[];
  onlyA: string[];
  onlyB: string[];
  /** entradas de `sources` distintas */
  sourcesDiffer: string[];
  identical: boolean;
}

/** Compara dos manifiestos: mismas rutas, mismos hashes y mismas fuentes. */
export function compareManifests(a: Manifest, b: Manifest): ManifestDiff {
  const changed: ManifestDiff["changed"] = [];
  const onlyA: string[] = [];
  const onlyB: string[] = [];
  for (const [p, h] of Object.entries(a.files)) {
    const o = b.files[p];
    if (o === undefined) onlyA.push(p);
    else if (o !== h) changed.push({ path: p, a: h, b: o });
  }
  for (const p of Object.keys(b.files)) {
    if (a.files[p] === undefined) onlyB.push(p);
  }
  const sourcesDiffer: string[] = [];
  for (const k of new Set([
    ...Object.keys(a.sources),
    ...Object.keys(b.sources),
  ])) {
    if (a.sources[k] !== b.sources[k]) sourcesDiffer.push(k);
  }
  return {
    changed,
    onlyA,
    onlyB,
    sourcesDiffer,
    identical:
      changed.length === 0 &&
      onlyA.length === 0 &&
      onlyB.length === 0 &&
      sourcesDiffer.length === 0 &&
      a.version === b.version,
  };
}

export function readManifest(out: string): Manifest {
  return JSON.parse(
    fs.readFileSync(path.join(out, "manifest.json"), "utf8"),
  ) as Manifest;
}

export interface ReproRun {
  out: string;
  cache: string;
  seconds: number;
  code: number;
  files: number;
  version: string;
}

export interface ReproReport {
  runs: ReproRun[];
  diff: ManifestDiff;
  /** `all` con `--limit N` (muestra) o completo si es `null` */
  limit: number | null;
  /** primeras diferencias, como mucho 50 */
  sample: ManifestDiff["changed"];
  ok: boolean;
}

export interface ReproOpts {
  /** directorio de trabajo: contiene `run1/{out,cache}` y `run2/{out,cache}` */
  workDir: string;
  jobs: number;
  /** muestra: `--limit N` en `all` (por defecto, completo) */
  limit?: number;
  /** conservar las salidas al terminar (por defecto se borran) */
  keep?: boolean;
  log?: (m: string) => void;
}

function runAll(
  out: string,
  cache: string,
  jobs: number,
  limit: number | undefined,
  logFile: string,
): Promise<number> {
  const args = [
    "--import",
    TSX_IMPORT,
    CLI,
    "all",
    "--skip-verify",
    "--out",
    out,
    "--cache",
    cache,
    "--jobs",
    String(jobs),
    ...(limit !== undefined ? ["--limit", String(limit)] : []),
  ];
  return new Promise((resolve) => {
    const log = fs.createWriteStream(logFile);
    const p = spawn(process.execPath, args, {
      cwd: ROOT,
      stdio: ["ignore", "pipe", "pipe"],
    });
    p.stdout.pipe(log, { end: false });
    p.stderr.pipe(log, { end: false });
    p.on("close", (code) => {
      log.end();
      resolve(code ?? 1);
    });
  });
}

/** Dos ejecuciones limpias de `all` y comparación de sus manifiestos. */
export async function runRepro(opts: ReproOpts): Promise<ReproReport> {
  const log = opts.log ?? (() => {});
  const runs: ReproRun[] = [];
  for (const n of [1, 2]) {
    const dir = path.join(opts.workDir, `run${n}`);
    fs.rmSync(dir, { recursive: true, force: true });
    const out = path.join(dir, "out");
    const cache = path.join(dir, "cache");
    fs.mkdirSync(out, { recursive: true });
    fs.mkdirSync(cache, { recursive: true });
    const t0 = Date.now();
    log(`repro: ejecución ${n} en ${dir}`);
    const code = await runAll(
      out,
      cache,
      opts.jobs,
      opts.limit,
      path.join(dir, "all.log"),
    );
    const m = fs.existsSync(path.join(out, "manifest.json"))
      ? readManifest(out)
      : undefined;
    runs.push({
      out,
      cache,
      seconds: Math.round((Date.now() - t0) / 1000),
      code,
      files: m ? Object.keys(m.files).length : 0,
      version: m?.version ?? "",
    });
    if (!m)
      throw new Error(
        `repro: la ejecución ${n} no produjo manifest.json (código ${code}), ver ${dir}/all.log`,
      );
  }
  const [r1, r2] = runs as [ReproRun, ReproRun];
  const diff = compareManifests(readManifest(r1.out), readManifest(r2.out));
  const report: ReproReport = {
    runs,
    diff,
    limit: opts.limit ?? null,
    sample: diff.changed.slice(0, 50),
    ok: diff.identical && runs.every((r) => r.files > 0),
  };
  if (!opts.keep && report.ok) {
    for (const n of [1, 2]) {
      fs.rmSync(path.join(opts.workDir, `run${n}`), {
        recursive: true,
        force: true,
      });
    }
  }
  return report;
}

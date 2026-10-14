/** T7: etapa `pnpm pipeline sprites` (sprites, criaturas, auras, jinetes y accesorios). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { CensusFile } from "../census/types";
import type { PipelinePaths } from "../config";
import { loadCensus, swfAbs } from "../shapes/icon-common";
import { dirBytes, mb } from "../shapes/warnings";
import { ensureDir, globToRegExp } from "../util/fs";
import { stableStringify } from "../util/json";
import { runPool } from "../util/pool";
import { exportAccessories } from "./accessories";
import type { SpriteFileResult, SpriteTask } from "./file";
import type { SpriteKind, SpriteWarning } from "./types";

export interface SpritesSummary {
  /** sprites + criaturas + auras publicados */
  sprites: number;
  parts: number;
  baked: number;
  riders: number;
  accessories: number;
  errors: number;
}

/** Línea final fijada por el sprint (criterio de aceptación de T7). */
export function formatSpritesSummary(s: SpritesSummary): string {
  return `sprites: ${s.sprites} sprites (${s.parts} parts, ${s.baked} baked), ${s.riders} riders, ${s.accessories} accessories, ${s.errors} errores`;
}

const WORKER = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "file-worker.ts",
);

type Ok = Extract<SpriteFileResult, { ok: true }>;
type Failed = Extract<SpriteFileResult, { ok: false }>;

export interface SpriteRunResult {
  ok: Ok[];
  failed: Failed[];
  seconds: number;
}

const OUT_DIR: Record<SpriteKind, string> = {
  sprite: "sprites",
  rider: "riders",
  creature: "creatures",
  aura: "auras",
  object: "tiles/composed",
};

function kindOf(f: CensusFile): SpriteKind | null {
  if (f.category === "rider") return "rider";
  if (f.category !== "sprite") return null;
  if (f.sub === "creature") return "creature";
  if (f.sub === "aura") return "aura";
  if (f.sub === "actor") return "sprite";
  return null;
}

/** Tareas de los sprites no excluidos del censo, de mayor a menor SWF. */
export function spriteTasks(
  paths: PipelinePaths,
  opts: {
    only?: string;
    limit?: number;
    categories?: ("sprite" | "rider")[];
    censusFiles?: CensusFile[];
  },
): SpriteTask[] {
  const census = opts.censusFiles ?? loadCensus(paths).files;
  const re = opts.only ? globToRegExp(opts.only) : null;
  const cats: string[] = opts.categories ?? ["sprite", "rider"];
  let files = census
    .filter(
      (f) =>
        !f.excluded &&
        cats.includes(f.category) &&
        kindOf(f) !== null &&
        (!re || re.test(f.path)),
    )
    .sort((a, b) => (a.path < b.path ? -1 : 1));
  if (opts.limit !== undefined) files = files.slice(0, opts.limit);
  const tasks = files.map((f): SpriteTask => {
    const kind = kindOf(f) as SpriteKind;
    const gfx = path.basename(f.path, ".swf");
    return {
      rel: f.path,
      abs: swfAbs(paths, f.path),
      sha1: f.sha1,
      kind,
      // `2720a.swf` existe junto a `2720.swf`: el directorio conserva el nombre, gfxId son sus dígitos
      gfxId: Number.parseInt(gfx, 10),
      mode: f.category === "rider" ? "parts" : (f.sprite?.mode ?? "baked"),
      // revisión T8: lo que el censo hornea se intenta en piezas (ver `file.ts`)
      preferParts: f.category !== "rider" && f.sprite?.mode !== "parts",
      outDir: path.join(paths.out, OUT_DIR[kind], gfx),
      cacheDir: paths.cache,
      bytes: f.bytes,
    };
  });
  // lo más grande primero: el último trabajo no deja a un worker esperando
  return tasks.sort((a, b) => b.bytes - a.bytes);
}

export async function runSpriteTasks(
  tasks: SpriteTask[],
  jobs: number,
  label: string,
): Promise<SpriteRunResult> {
  const t0 = Date.now();
  let done = 0;
  const results = await runPool<SpriteTask, SpriteFileResult>(
    tasks,
    WORKER,
    jobs,
    (i, r) => {
      done += 1;
      const t = tasks[i] as SpriteTask;
      const msg = r.ok
        ? `${r.mode} ${r.anims} anims, ${r.frames} frames, ${r.textures} texturas, ${r.seconds}s`
        : `ERROR ${r.error.split("\n")[0]}`;
      console.log(`[${label} ${done}/${tasks.length}] ${t.rel}: ${msg}`);
    },
  );
  return {
    ok: results.filter((r): r is Ok => r.ok),
    failed: results.filter((r): r is Failed => !r.ok),
    seconds: Math.round((Date.now() - t0) / 1000),
  };
}

function bumpCount(m: Record<string, number>, k: string): void {
  m[k] = (m[k] ?? 0) + 1;
}

export async function stageSprites(
  paths: PipelinePaths,
  opts: { jobs: number; only?: string; limit?: number },
): Promise<SpritesSummary & { code: number }> {
  const t0 = Date.now();
  const tasks = spriteTasks(paths, {
    ...(opts.only !== undefined ? { only: opts.only } : {}),
    ...(opts.limit !== undefined ? { limit: opts.limit } : {}),
  });
  const run = await runSpriteTasks(tasks, opts.jobs, "sprites");
  const acc = await exportAccessories(paths, {
    jobs: opts.jobs,
    ...(opts.only !== undefined ? { only: opts.only } : {}),
    ...(opts.limit !== undefined ? { limit: opts.limit } : {}),
  });

  const sprites = run.ok.filter((r) => r.kind !== "rider");
  const riders = run.ok.filter((r) => r.kind === "rider");
  const errors =
    run.failed.length +
    acc.errors.length +
    run.ok.reduce((n, r) => n + r.errors.length, 0);
  const summary: SpritesSummary = {
    sprites: sprites.length,
    parts: sprites.filter((r) => r.mode === "parts").length,
    baked: sprites.filter((r) => r.mode === "baked").length,
    riders: riders.length,
    accessories: acc.written,
    errors,
  };

  // informes
  ensureDir(paths.build);
  const warnings: SpriteWarning[] = [
    ...run.ok.flatMap((r) => r.warnings),
    ...acc.warnings,
  ].sort((a, b) =>
    a.file !== b.file ? (a.file < b.file ? -1 : 1) : a.code < b.code ? -1 : 1,
  );
  const counts: Record<string, number> = {};
  for (const w of warnings) bumpCount(counts, w.code);
  fs.writeFileSync(
    path.join(paths.build, "sprites-warnings.json"),
    stableStringify({
      counts,
      errors: [
        ...run.failed.map((f) => `${f.rel}: ${f.error.split("\n")[0]}`),
        ...acc.errors,
        ...run.ok.flatMap((r) => r.errors),
      ],
      warnings,
    }),
  );
  const sum = (xs: Ok[], f: (r: Ok) => number): number =>
    xs.reduce((n, r) => n + f(r), 0);
  const lines: string[] = [formatSpritesSummary(summary), ""];
  for (const kind of ["sprite", "creature", "aura", "rider"] as const) {
    for (const mode of ["parts", "baked"] as const) {
      const xs = run.ok.filter((r) => r.kind === kind && r.mode === mode);
      if (xs.length === 0) continue;
      lines.push(
        `${kind}/${mode}: ${xs.length} ficheros, ${sum(xs, (r) => r.anims)} animaciones, ${sum(xs, (r) => r.frames)} frames, ${sum(xs, (r) => r.parts)} partes, ${sum(xs, (r) => r.textures)} texturas, atlas ${mb(sum(xs, (r) => r.atlasBytes))}, meta.json.gz ${mb(sum(xs, (r) => r.metaBytes))} (JSON ${mb(sum(xs, (r) => r.metaJsonBytes))})`,
      );
    }
  }
  const outBytes = ["sprites", "riders", "creatures", "auras", "accessories"]
    .map((d) => dirBytes(path.join(paths.out, d)))
    .reduce((a, b) => a + b, 0);
  lines.push(
    `accessories: ${acc.written} símbolos (${acc.outOfChain} fuera de la cadena), ${acc.duplicates} repetidos`,
    `total en disco (presupuesto de sprites, A §9.9): ${mb(outBytes)}`,
    `special: ${run.ok.filter((r) => r.special).length} ficheros`,
    `avisos: ${JSON.stringify(counts)}`,
    `tamaños: sprites ${mb(dirBytes(path.join(paths.out, "sprites")))}, riders ${mb(dirBytes(path.join(paths.out, "riders")))}, creatures ${mb(dirBytes(path.join(paths.out, "creatures")))}, auras ${mb(dirBytes(path.join(paths.out, "auras")))}, accessories ${mb(dirBytes(path.join(paths.out, "accessories")))}`,
    `tiempo: ${Math.round((Date.now() - t0) / 1000)} s (${opts.jobs} workers)`,
  );
  const biggest = [...run.ok]
    .sort((a, b) => b.metaBytes + b.atlasBytes - (a.metaBytes + a.atlasBytes))
    .slice(0, 10);
  lines.push("", "mayores salidas:");
  for (const r of biggest) {
    lines.push(
      `  ${r.rel}: meta ${mb(r.metaBytes)}, atlas ${mb(r.atlasBytes)}, ${r.frames} frames`,
    );
  }
  fs.writeFileSync(
    path.join(paths.build, "sprites-summary.txt"),
    `${lines.join("\n")}\n`,
  );
  console.log(formatSpritesSummary(summary));
  return { ...summary, code: errors > 0 ? 1 : 0 };
}

/**
 * Etapa `pnpm pipeline spells` (sprint 09): T2 hornea los efectos de línea de tiempo, paramétricos
 * y sin AS; T3 exporta el programa de los procedurales y de los paramétricos desviados.
 */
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
import type { SpellFileResult, SpellTask } from "./file";
import {
  SPELL_META_FILE,
  type SpellCls,
  type SpellMeta,
  type SpellWarning,
} from "./types";

export interface SpellsSummary {
  /** efectos del censo */
  total: number;
  byCls: Record<SpellCls, number>;
  /** horneados en esta pasada */
  baked: number;
  anchored: number;
  needsProgram: number;
  /** programas escritos (procedurales y needsProgram) */
  programs: number;
  errors: number;
}

const WORKER = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "file-worker.ts",
);

type Ok = Extract<SpellFileResult, { ok: true }>;
type Failed = Extract<SpellFileResult, { ok: false }>;

const OUT_DIR = "spells";

export function formatSpellsSummary(s: SpellsSummary): string {
  const c = s.byCls;
  return `spells: ${s.total} efectos (${c.timeline} timeline, ${c.parametric} parametric, ${c.noAs} noAs, ${c.procedural} procedural), ${s.errors} errores`;
}

/** Tareas: todos los efectos del censo, de mayor a menor SWF. */
export function spellTasks(
  paths: PipelinePaths,
  opts: { only?: string; limit?: number; censusFiles?: CensusFile[] },
): SpellTask[] {
  const census = opts.censusFiles ?? loadCensus(paths).files;
  const re = opts.only ? globToRegExp(opts.only) : null;
  let files = census
    .filter(
      (f) =>
        f.category === "spell" &&
        !f.excluded &&
        f.spell !== undefined &&
        (!re || re.test(f.path)),
    )
    .sort((a, b) => (a.path < b.path ? -1 : 1));
  if (opts.limit !== undefined) files = files.slice(0, opts.limit);
  const tasks = files.map((f): SpellTask => {
    const stem = path.basename(f.path, ".swf");
    return {
      rel: f.path,
      abs: swfAbs(paths, f.path),
      sha1: f.sha1,
      stem,
      cls: (f.spell as { cls: SpellCls }).cls,
      outDir: path.join(paths.out, OUT_DIR, stem),
      cacheDir: paths.cache,
      bytes: f.bytes,
    };
  });
  return tasks.sort((a, b) => b.bytes - a.bytes);
}

export async function runSpellTasks(
  tasks: SpellTask[],
  jobs: number,
  label: string,
): Promise<{ ok: Ok[]; failed: Failed[]; seconds: number }> {
  const t0 = Date.now();
  let done = 0;
  const results = await runPool<SpellTask, SpellFileResult>(
    tasks,
    WORKER,
    jobs,
    (i, r) => {
      done += 1;
      const t = tasks[i] as SpellTask;
      const msg = r.ok
        ? `${r.symbols.length} símbolos, ${r.ticks} ticks, ${r.textures} texturas, ${r.seconds}s`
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

/** `spells/index.json` a partir de las carpetas de salida (así `--only` no borra lo demás). */
export function writeSpellsIndex(paths: PipelinePaths): number {
  const dir = path.join(paths.out, OUT_DIR);
  const index: Record<
    string,
    { cls: SpellCls; symbols: string[]; hasProgram: boolean }
  > = {};
  if (fs.existsSync(dir)) {
    for (const e of fs
      .readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (!e.isDirectory()) continue;
      const file = path.join(dir, e.name, SPELL_META_FILE);
      if (!fs.existsSync(file)) continue;
      const m = JSON.parse(fs.readFileSync(file, "utf8")) as SpellMeta;
      index[e.name] = {
        cls: m.cls,
        symbols: Object.keys(m.symbols),
        hasProgram: m.program !== undefined,
      };
    }
  }
  fs.writeFileSync(path.join(dir, "index.json"), stableStringify(index));
  return Object.keys(index).length;
}

export async function stageSpells(
  paths: PipelinePaths,
  opts: { jobs: number; only?: string; limit?: number },
): Promise<SpellsSummary & { code: number }> {
  const t0 = Date.now();
  const census = loadCensus(paths).files.filter(
    (f) => f.category === "spell" && f.spell !== undefined,
  );
  const byCls: Record<SpellCls, number> = {
    timeline: 0,
    parametric: 0,
    procedural: 0,
    noAs: 0,
  };
  for (const f of census) byCls[(f.spell as { cls: SpellCls }).cls] += 1;

  const tasks = spellTasks(paths, {
    ...(opts.only !== undefined ? { only: opts.only } : {}),
    ...(opts.limit !== undefined ? { limit: opts.limit } : {}),
  });
  ensureDir(path.join(paths.out, OUT_DIR));
  const run = await runSpellTasks(tasks, opts.jobs, "spells");
  const indexed = writeSpellsIndex(paths);

  const errors =
    run.failed.length + run.ok.reduce((n, r) => n + r.errors.length, 0);
  const summary: SpellsSummary = {
    total: census.length,
    byCls,
    baked: run.ok.length,
    anchored: run.ok.filter((r) => r.anchor).length,
    needsProgram: run.ok.filter((r) => r.needsProgram).length,
    programs: run.ok.filter((r) => r.program).length,
    errors,
  };

  // informes
  ensureDir(paths.build);
  const warnings: SpellWarning[] = run.ok
    .flatMap((r) => r.warnings)
    .sort((a, b) =>
      a.file !== b.file ? (a.file < b.file ? -1 : 1) : a.code < b.code ? -1 : 1,
    );
  const counts: Record<string, number> = {};
  for (const w of warnings) counts[w.code] = (counts[w.code] ?? 0) + 1;
  fs.writeFileSync(
    path.join(paths.build, "spells-warnings.json"),
    stableStringify({
      counts,
      errors: [
        ...run.failed.map((f) => `${f.rel}: ${f.error.split("\n")[0]}`),
        ...run.ok.flatMap((r) => r.errors),
      ],
      warnings,
    }),
  );
  const sum = (f: (r: Ok) => number): number =>
    run.ok.reduce((n, r) => n + f(r), 0);
  const list = (pred: (r: Ok) => boolean): string =>
    run.ok
      .filter(pred)
      .map((r) => r.stem)
      .join(" ");
  const warned =
    (code: SpellWarning["code"]) =>
    (r: Ok): boolean =>
      r.warnings.some((w) => w.code === code);
  const opsTotal: Record<string, number> = {};
  for (const r of run.ok) {
    if (r.cls !== "procedural") continue;
    for (const [k, v] of Object.entries(r.program?.ops ?? {})) {
      opsTotal[k] = (opsTotal[k] ?? 0) + v;
    }
  }
  const outBytes = dirBytes(path.join(paths.out, OUT_DIR));
  const lines = [
    formatSpellsSummary(summary),
    "",
    `anclados (cellFrom/cellTo): ${summary.anchored}`,
    `con programa además del horneado (needsProgram): ${summary.needsProgram}`,
    `  paramétricos desviados: ${run.ok.filter(warned("divertedToProcedural")).length}: ${list(warned("divertedToProcedural"))}`,
    `  horneado aproximado (special o random, T5): ${run.ok.filter(warned("approximateBake")).length}: ${list(warned("approximateBake"))}`,
    `con special (scripts que el horneado no reproduce): ${run.ok.filter((r) => r.special).length}: ${list((r) => r.special)}`,
    `con tiradas random fijadas a 0: ${run.ok.filter((r) => r.randomized).length}: ${list((r) => r.randomized)}`,
    `programas: ${summary.programs}, JSON ${mb(sum((r) => r.program?.bytes ?? 0))}, piezas ${sum((r) => r.program?.pieces ?? 0)} (formas ${sum((r) => r.program?.shapes ?? 0)}, morph ${sum((r) => r.program?.morphs ?? 0)}, textos o botones ${sum((r) => r.program?.texts ?? 0)}), morph vacíos sondeados ${sum((r) => r.program?.probedEmpty ?? 0)}`,
    `opcodes de los programas de procedurales (${Object.keys(opsTotal).length}): ${Object.entries(
      opsTotal,
    )
      .sort()
      .map(([k, v]) => `${k}=${v}`)
      .join(" ")}`,
    `ticks grabados: ${sum((r) => r.ticks)}, texturas: ${sum((r) => r.textures)}`,
    `atlas ${mb(sum((r) => r.atlasBytes))}, meta.json ${mb(sum((r) => r.metaBytes))}`,
    `carpeta spells/ en disco (incluye ${indexed} efectos indexados): ${mb(outBytes)}`,
    `avisos: ${JSON.stringify(counts)}`,
    `tiempo: ${Math.round((Date.now() - t0) / 1000)} s (${opts.jobs} workers)`,
  ];
  const biggest = [...run.ok]
    .sort((a, b) => b.metaBytes + b.atlasBytes - (a.metaBytes + a.atlasBytes))
    .slice(0, 10);
  lines.push("", "mayores salidas:");
  for (const r of biggest) {
    lines.push(
      `  ${r.rel}: meta ${mb(r.metaBytes)}, atlas ${mb(r.atlasBytes)}, ${r.ticks} ticks`,
    );
  }
  fs.writeFileSync(
    path.join(paths.build, "spells-summary.txt"),
    `${lines.join("\n")}\n`,
  );
  console.log(formatSpellsSummary(summary));
  return { ...summary, code: errors > 0 ? 1 : 0 };
}

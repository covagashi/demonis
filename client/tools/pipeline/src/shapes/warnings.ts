import fs from "node:fs";
import path from "node:path";

import { PIPELINE_DIR, type PipelinePaths } from "../config";
import { ensureDir } from "../util/fs";
import { stableStringify } from "../util/json";

/** Aviso de sanidad o de conversión de una textura. */
export interface ShapeWarning {
  stage: string;
  /** nombre de la textura (`g3_f2`) o del fichero de salida */
  texture: string;
  /** símbolo al que pertenece (`g3`), si lo hay */
  symbol?: string;
  rule: string;
  detail: string;
  /** motivo por el que el aviso es esperable y no cuenta como fallo (lo decide la etapa, no el humano) */
  explained?: string;
}

export interface KnownIssue {
  /** textura exacta (`o26_f1`) */
  texture?: string;
  /** o todas las texturas de un símbolo (`o26`) */
  symbol?: string;
  rule: string;
  reason: string;
  sprint?: string;
}

export function loadKnownIssues(): KnownIssue[] {
  const p = path.join(PIPELINE_DIR, "shapes", "known-issues.json");
  const raw = JSON.parse(fs.readFileSync(p, "utf8")) as KnownIssue[];
  for (const k of raw) {
    if (!k.rule || !k.reason || (!k.texture && !k.symbol)) {
      throw new Error(
        `known-issues.json: entrada inválida ${JSON.stringify(k)} (hace falta rule, reason y texture o symbol)`,
      );
    }
  }
  return raw;
}

export function isKnown(w: ShapeWarning, known: KnownIssue[]): boolean {
  if (w.explained !== undefined) return true;
  return known.some(
    (k) =>
      k.rule === w.rule &&
      ((k.texture !== undefined && k.texture === w.texture) ||
        (k.symbol !== undefined && k.symbol === w.symbol)),
  );
}

/**
 * Escribe `BUILD/shapes-warnings.json` fusionando los avisos de cada etapa (un fichero por
 * etapa en `CACHE/shapes/warnings-<etapa>.json`) y devuelve los que no están en
 * `known-issues.json`.
 */
export function recordWarnings(
  paths: PipelinePaths,
  stage: string,
  warnings: ShapeWarning[],
): ShapeWarning[] {
  const known = loadKnownIssues();
  const dir = path.join(paths.cache, "shapes");
  ensureDir(dir);
  const tagged = warnings.map((w) => ({ ...w, known: isKnown(w, known) }));
  fs.writeFileSync(
    path.join(dir, `warnings-${stage}.json`),
    stableStringify(tagged),
  );
  const all: unknown[] = [];
  for (const f of fs.readdirSync(dir).sort()) {
    if (f.startsWith("warnings-") && f.endsWith(".json")) {
      all.push(
        ...(JSON.parse(
          fs.readFileSync(path.join(dir, f), "utf8"),
        ) as unknown[]),
      );
    }
  }
  ensureDir(paths.build);
  fs.writeFileSync(
    path.join(paths.build, "shapes-warnings.json"),
    stableStringify({ warnings: all }),
  );
  return warnings.filter((w) => !isKnown(w, known));
}

const SUMMARY_ORDER = [
  "shapes-tiles",
  "shapes-backgrounds",
  "shapes-items",
  "shapes-artworks",
  "shapes-icons",
  "shapes-audio",
  "shapes-demonis",
] as const;

/** Tamaño total en bytes de los ficheros bajo `dir` (0 si no existe). */
export function dirBytes(dir: string): number {
  if (!fs.existsSync(dir)) return 0;
  let n = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    n += e.isDirectory() ? dirBytes(p) : fs.statSync(p).size;
  }
  return n;
}

export const mb = (bytes: number): string =>
  `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

/**
 * Imprime la línea de resumen de una etapa y deja sus líneas en
 * `CACHE/shapes/summary-<etapa>.txt`; `BUILD/shapes-summary.txt` es la concatenación en orden
 * fijo de las etapas que existan.
 */
export function reportStage(
  paths: PipelinePaths,
  stage: (typeof SUMMARY_ORDER)[number],
  line: string,
  detail: string[] = [],
): void {
  console.log(line);
  const dir = path.join(paths.cache, "shapes");
  ensureDir(dir);
  fs.writeFileSync(
    path.join(dir, `summary-${stage}.txt`),
    `${[line, ...detail.map((d) => `  ${d}`)].join("\n")}\n`,
  );
  const parts: string[] = [];
  for (const s of SUMMARY_ORDER) {
    try {
      parts.push(fs.readFileSync(path.join(dir, `summary-${s}.txt`), "utf8"));
    } catch {
      // etapa aún no ejecutada
    }
  }
  ensureDir(paths.build);
  fs.writeFileSync(
    path.join(paths.build, "shapes-summary.txt"),
    parts.join(""),
  );
}

/** Borra de `dir` los subdirectorios que no están en `keep` (cachés de etiquetas antiguas). */
export function pruneOldTags(dir: string, keep: string[]): void {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory() && !keep.includes(e.name)) {
      fs.rmSync(path.join(dir, e.name), { recursive: true, force: true });
    }
  }
}

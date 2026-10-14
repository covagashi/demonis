import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { assertDataFile, evaluateData, type Json } from "../avm1/eval";
import { PIPELINE_VERSION, type PipelinePaths } from "../config";
import { parseSwf } from "../swf/parse";
import { ensureDir } from "../util/fs";
import { stableStringify } from "../util/json";

/**
 * Etiqueta de formato de las cachés de las etapas `data-*`: versión del pipeline más un hash
 * del código que produce los JSON (parser SWF, evaluador, etapas y `stableStringify`), así que
 * cualquier cambio de esos ficheros invalida la caché sin tener que acordarse de subir nada.
 */
export const DATA_CACHE_TAG = `${PIPELINE_VERSION}-${codeHash()}`;

function codeHash(): string {
  const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const files = [
    ...["swf", "data"].flatMap((d) =>
      fs
        .readdirSync(path.join(src, d))
        .filter((f) => f.endsWith(".ts"))
        .map((f) => path.join(src, d, f)),
    ),
    path.join(src, "avm1", "eval.ts"),
    path.join(src, "avm1", "iter.ts"),
    path.join(src, "util", "json.ts"),
  ].sort();
  const h = createHash("sha1");
  for (const f of files)
    h.update(f.slice(src.length)).update(fs.readFileSync(f));
  return h.digest("hex").slice(0, 8);
}

/** Resultado de un worker: o bien datos, o bien el mensaje de error (con el fichero). */
export type WorkerOutcome<T> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

export const errorMessage = (e: unknown): string =>
  e instanceof Error ? e.message : String(e);

/** Lee un SWF de datos, lo evalúa y comprueba que es de datos (sin control de flujo). */
export function evalDataSwf(abs: string): Record<string, Json> {
  const sw = parseSwf(fs.readFileSync(abs));
  const { globals, stats } = evaluateData(sw);
  assertDataFile(stats);
  return globals;
}

const isExternal = (v: Json): boolean =>
  v !== null &&
  typeof v === "object" &&
  !Array.isArray(v) &&
  Object.hasOwn(v, "__ext__");

/**
 * Quita las variables cuyo valor es un marcador externo y, si `fileMarks`, las
 * claves `FILE_BEGIN` y `FILE_END` (exigiendo `FILE_END === true`).
 */
export function cleanGlobals(
  globals: Record<string, Json>,
  fileMarks: boolean,
): Record<string, Json> {
  if (fileMarks && globals.FILE_END !== true) {
    throw new Error("falta FILE_END === true (fichero incompleto)");
  }
  const out = Object.create(null) as Record<string, Json>;
  for (const [k, v] of Object.entries(globals)) {
    if (isExternal(v)) continue;
    if (fileMarks && (k === "FILE_BEGIN" || k === "FILE_END")) continue;
    out[k] = v;
  }
  return out;
}

/**
 * Caché por fichero de una etapa: un único `index.json` con una entrada por
 * clave, válida mientras coincida el sha1 del origen y la etiqueta de formato.
 */
export class StageCache<E extends { sha1: string }> {
  private entries: Record<string, E> = {};
  private dirty = false;

  constructor(
    private readonly dir: string,
    private readonly tag: string = DATA_CACHE_TAG,
  ) {
    ensureDir(dir);
    try {
      const raw = JSON.parse(
        fs.readFileSync(path.join(dir, "index.json"), "utf8"),
      ) as { v: string; entries: Record<string, E> };
      if (raw.v === tag) this.entries = raw.entries;
    } catch {
      // sin caché o corrupta: se recalcula todo
    }
  }

  get(key: string, sha1: string): E | undefined {
    const e = this.entries[key];
    return e && e.sha1 === sha1 ? e : undefined;
  }

  set(key: string, entry: E): void {
    this.entries[key] = entry;
    this.dirty = true;
  }

  save(): void {
    if (!this.dirty) return;
    fs.writeFileSync(
      path.join(this.dir, "index.json"),
      stableStringify({ v: this.tag, entries: this.entries }),
    );
    this.dirty = false;
  }
}

/** `sources.json` de la etapa, que `publish` suma al manifest. */
export function writeSources(
  cacheDir: string,
  sources: Record<string, string>,
): void {
  ensureDir(cacheDir);
  fs.writeFileSync(
    path.join(cacheDir, "sources.json"),
    stableStringify(sources),
  );
}

const SUMMARY_ORDER = ["data-lang", "data-maps", "data-demonis"] as const;

/**
 * Cada etapa deja sus líneas en `.pipeline-cache/<etapa>/summary.txt`;
 * `BUILD/data-summary.txt` es la concatenación en orden fijo de las que existan.
 */
export function writeDataSummary(
  paths: PipelinePaths,
  stage: (typeof SUMMARY_ORDER)[number],
  lines: string[],
): void {
  const dir = path.join(paths.cache, stage);
  ensureDir(dir);
  fs.writeFileSync(path.join(dir, "summary.txt"), `${lines.join("\n")}\n`);
  const parts: string[] = [];
  for (const s of SUMMARY_ORDER) {
    try {
      parts.push(
        fs.readFileSync(path.join(paths.cache, s, "summary.txt"), "utf8"),
      );
    } catch {
      // etapa aún no ejecutada
    }
  }
  ensureDir(paths.build);
  fs.writeFileSync(
    path.join(paths.build, "data-summary.txt"),
    parts.join("\n"),
  );
}

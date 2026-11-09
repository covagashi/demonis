import fs from "node:fs";
import path from "node:path";

import { evaluateData } from "../avm1/eval";
import type { PipelinePaths } from "../config";
import { parseSwf } from "../swf/parse";
import { ensureDir } from "../util/fs";
import { stableStringify } from "../util/json";

/**
 * Etapa `docs` (sprint 47, H16): carteles, libros, pergaminos y pistas que abre `dCK<id>_<versión>`
 * (`server/game/src/area/map/entity/InteractiveObject.kt:240-320`). Cada
 * `data/docs/es_<id>_<versión>.swf` del retrocliente es un SWF de datos que asigna sobre `this`
 * `type` (`book`, `parchment`, `roadsignleft`, ...), `title`, `subtitle`, `author`, `style`,
 * `pages` (HTML del Flash) y `chapters`. Salida: `assets-out/data/docs-es.json`,
 * `{ "<id>_<versión>": { type, title, subtitle, author, style, pages, chapters } }`.
 */

export interface DocEntry {
  type: string;
  title: string;
  subtitle: string;
  author: string;
  style: number;
  pages: string[];
  chapters: unknown[];
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");

/** `new Array()` sale del evaluador como diccionario `{ "0": ..., "1": ... }` (igual que la referencia). */
function list(v: unknown): unknown[] {
  if (Array.isArray(v)) return v;
  if (v === null || typeof v !== "object") return [];
  return Object.entries(v as Record<string, unknown>)
    .filter(([k]) => /^\d+$/u.test(k))
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([, x]) => x);
}

export function readDoc(raw: Buffer): DocEntry {
  const { globals } = evaluateData(parseSwf(raw), { thisIsGlobals: true });
  const g = globals as Record<string, unknown>;
  const pages = list(g.pages).map((p) => (typeof p === "string" ? p : ""));
  return {
    type: str(g.type),
    title: str(g.title),
    subtitle: str(g.subtitle),
    author: str(g.author),
    style: typeof g.style === "number" ? g.style : 0,
    pages,
    chapters: list(g.chapters),
  };
}

export async function stageDocs(
  paths: PipelinePaths,
  lang = "es",
): Promise<{ entries: number; code: number }> {
  const dir = path.join(paths.rc, "data", "docs");
  if (!fs.existsSync(dir)) {
    console.error(`docs: no existe ${dir}`);
    return { entries: 0, code: 1 };
  }
  const out: Record<string, DocEntry> = {};
  const prefix = `${lang}_`;
  for (const name of fs.readdirSync(dir).sort()) {
    if (!name.startsWith(prefix) || !name.endsWith(".swf")) continue;
    const key = name.slice(prefix.length, -".swf".length);
    out[key] = readDoc(fs.readFileSync(path.join(dir, name)));
  }
  const target = path.join(paths.out, "data");
  ensureDir(target);
  fs.writeFileSync(
    path.join(target, `docs-${lang}.json`),
    stableStringify(out),
  );
  console.log(`docs: ${Object.keys(out).length} documentos (${lang})`);
  return { entries: Object.keys(out).length, code: 0 };
}

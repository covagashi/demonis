import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { PIPELINE_DIR, type PipelinePaths } from "../config";
import { ensureDir } from "../util/fs";
import { stableStringifyPretty } from "../util/json";
import { cleanGlobals, evalDataSwf } from "./common";
import { parseVersions, resolveLangSwf } from "./lang";
import { OVERRIDES_FILE, type Overrides, readJsonFile } from "./lang-overrides";

/**
 * Etapa `lang-translate` (sprint 32, T8a): herramienta para traducir al español las claves del
 * lang que `fillMissing` (`lang.ts`) copió del francés. No traduce: extrae lotes para quien
 * traduce, junta los lotes traducidos en `lang-es-overrides.json` y comprueba la cobertura.
 */

export const LANG_TRANSLATE_DIR = path.join(PIPELINE_DIR, "lang-translate");
export const BATCHES_DIR = path.join(LANG_TRANSLATE_DIR, "batches");
export const INDEX_FILE = path.join(LANG_TRANSLATE_DIR, "index.json");
export const GLOSSARY_FILE = path.join(LANG_TRANSLATE_DIR, "glossary.json");
export const MANUAL_FILE = path.join(PIPELINE_DIR, "lang-es-manual.json");

/** Cadenas por lote (aproximado: el último lote de cada familia lleva el resto). */
export const BATCH_SIZE = 400;

/** `{ familia: { rutaDeClave: hash } }`: las claves que hay que traducir y el lote donde está su texto. */
export type LangIndex = Record<string, Record<string, string>>;

export interface BatchItem {
  k: string;
  fr: string;
  es: string | null;
}
export interface Batch {
  id: string;
  /** Términos del glosario que aparecen en los textos del lote (ayuda para quien traduce). */
  glossary?: GlossaryTerm[];
  items: BatchItem[];
}
export interface GlossaryTerm {
  fr: string;
  es: string;
}
export interface Glossary {
  /** Si el texto francés contiene `fr` como palabra, el español debe contener `es` tal cual. */
  terms: GlossaryTerm[];
  /** Términos `fr` añadidos a mano: `glossary` los conserva al regenerar. */
  manual?: string[];
}

type Json = unknown;
type JsonObject = { [k: string]: Json };
const isObject = (v: Json): v is JsonObject =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Rutas (con los números como `#`) de los textos que hay que traducir, por familia. El resto de
 * cadenas del contenido copiado (códigos de efectos, fórmulas de hechizos, condiciones de
 * objetos, palabras del filtro de insultos, URL) no es texto de juego y se queda como está.
 * `crafts` e `itemstats` no tienen ninguna.
 */
export const TRANSLATABLE: Record<string, RegExp[]> = {
  lang: [/^[^/]+$/],
  skills: [/^SK\/#\/d$/],
  titles: [/^PT\/#\/t$/],
  interactiveobjects: [/^IO\/d\/#\/n$/],
  maps: [/^MA\/sa\/#\/n$/],
  dialog: [/^D\/a\/#$/, /^D\/q\/#$/],
  quests: [/^Q\/o\/#\/p\/#$/, /^Q\/s\/#\/[dn]$/, /^Q\/q\/#$/],
  items: [/^I\/u\/#\/(d|n|nn)$/],
  spells: [/^S\/#\/[dn]$/],
  effects: [/^E\/#\/d$/],
  npc: [/^N\/d\/#\/n$/],
  monsters: [/^M\/#\/n$/, /^MSR\/#\/n$/, /^MR\/#\/n$/],
  itemsets: [/^IS\/#\/n$/],
};

/** Familias que se extraen, en el orden de los lotes. */
export const LANG_TRANSLATE_FAMILIES = Object.keys(TRANSLATABLE).sort();

const normalizeKey = (key: string): string =>
  key
    .split("/")
    .map((s) => (/^\d+$/.test(s) ? "#" : s))
    .join("/");

export function isTranslatableKey(family: string, key: string): boolean {
  const pats = TRANSLATABLE[family];
  if (pats === undefined) return false;
  const n = normalizeKey(key);
  return pats.some((p) => p.test(n));
}

/** Hash corto del texto francés (identifica la cadena dentro de su familia). */
export const textHash = (text: string): string =>
  createHash("sha1").update(text, "utf8").digest("hex").slice(0, 10);

/**
 * Cadenas que no hay que traducir aunque estén en una ruta de texto: vacías, sin letras (números,
 * signos), direcciones web y nombres propios del glosario que son todo el texto.
 */
export function isKeepAsIs(text: string, glossary: Glossary): boolean {
  const t = text.trim();
  if (t === "") return true;
  if (!/\p{L}/u.test(t)) return true;
  if (/^https?:\/\//i.test(t)) return true;
  return glossary.terms.some((g) => g.fr === t && g.es === t);
}

export interface FilledString {
  key: string;
  fr: string;
}

/**
 * Cadenas de texto que `fillMissing(target, source)` añade: las hojas de cada subárbol que
 * `target` no tenía, en el orden del francés. Mismo recorrido que `fillMissing` (solo baja por
 * objetos que existen en los dos lados).
 */
export function collectFilledStrings(
  target: JsonObject,
  source: JsonObject,
  prefix: string[] = [],
  out: FilledString[] = [],
): FilledString[] {
  const leaves = (v: Json, p: string[]): void => {
    if (typeof v === "string") out.push({ key: p.join("/"), fr: v });
    else if (Array.isArray(v))
      for (let i = 0; i < v.length; i++) leaves(v[i], [...p, String(i)]);
    else if (isObject(v)) {
      for (const [k, x] of Object.entries(v)) leaves(x, [...p, k]);
    }
  };
  for (const [k, v] of Object.entries(source)) {
    if (k.includes("/"))
      throw new Error(`clave con "/": ${[...prefix, k].join("/")}`);
    if (!(k in target)) leaves(v, [...prefix, k]);
    else {
      const t = target[k];
      if (isObject(t) && isObject(v))
        collectFilledStrings(t, v, [...prefix, k], out);
    }
  }
  return out;
}

// ---------------------------------------------------------------- validación de textos

/**
 * Marcas que la traducción debe conservar tal cual: `%1`, `#1`, etiquetas HTML, saltos de línea,
 * `[NO_TRAD]`, `{nombre}` y la apertura `{~...` de los bloques de efectos (su texto interior sí
 * se traduce).
 */
const MARKS =
  /%\d+|#\d+|<[^<>]*>|\r|\n|\[NO_TRAD\]|\{[A-Za-z_]\w*\}|\{~[^\s}]*/g;

export const marksOf = (text: string): string[] =>
  (text.match(MARKS) ?? []).slice().sort();

/** Problemas de una traducción frente al original (lista vacía si es válida). */
export function validateTranslation(fr: string, es: string): string[] {
  const problems: string[] = [];
  if (es.trim() === "") problems.push("traducción vacía");
  const a = marksOf(fr).join(" ");
  const b = marksOf(es).join(" ");
  if (a !== b) problems.push(`marcas distintas: «${a}» frente a «${b}»`);
  const lead = (s: string) => /^\s*/.exec(s)?.[0] ?? "";
  const trail = (s: string) => /\s*$/.exec(s)?.[0] ?? "";
  if (lead(fr) !== lead(es)) problems.push("espacios iniciales distintos");
  if (trail(fr) !== trail(es)) problems.push("espacios finales distintos");
  return problems;
}

const escapeRe = (s: string): string =>
  s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wordRes = new Map<string, RegExp>();
/** `term` como palabra completa (sin letras ni cifras pegadas), sensible a mayúsculas. */
export function hasWord(text: string, term: string): boolean {
  let re = wordRes.get(term);
  if (re === undefined) {
    re = new RegExp(
      `(?<![\\p{L}\\p{N}])${escapeRe(term)}(?![\\p{L}\\p{N}])`,
      "u",
    );
    wordRes.set(term, re);
  }
  return re.test(text);
}

/** Términos del glosario que el francés usa y el español no respeta. */
export function glossaryViolations(
  fr: string,
  es: string,
  glossary: Glossary,
): GlossaryTerm[] {
  return glossary.terms.filter((g) => hasWord(fr, g.fr) && !hasWord(es, g.es));
}

// ---------------------------------------------------------------- ficheros versionados

export const loadGlossary = (file: string = GLOSSARY_FILE): Glossary =>
  readJsonFile<Glossary>(file, { terms: [] });

export function loadBatches(dir: string = BATCHES_DIR): Batch[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort(compareNatural)
    .map(
      (f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as Batch,
    );
}

function compareNatural(a: string, b: string): number {
  return a.localeCompare(b, "en", { numeric: true });
}

// ---------------------------------------------------------------- lectura del lang original

export type RawLang = Record<string, Json>;

/** Familia del lang tal como sale del SWF (sin completar), o `null` si el idioma no la tiene. */
export function loadRawFamily(
  paths: PipelinePaths,
  lang: string,
  family: string,
): RawLang | null {
  const langDir = path.join(paths.rc, "data", "lang");
  const entries = parseVersions(
    fs.readFileSync(path.join(langDir, `versions_${lang}.txt`), "utf8"),
    lang,
  );
  const entry = entries.find((e) => e.family === family);
  if (entry === undefined) return null;
  const files = fs.readdirSync(path.join(langDir, "swf"));
  const { file } = resolveLangSwf(entry, lang, files);
  return cleanGlobals(
    evalDataSwf(path.join(langDir, "swf", file)),
    true,
  ) as RawLang;
}

// ---------------------------------------------------------------- extract

export interface ExtractSummary {
  family: string;
  /** claves de texto que fillMissing copió */
  keys: number;
  /** cadenas únicas que hay que traducir */
  unique: number;
  /** claves que no se traducen (vacías, sin letras, glosario) */
  kept: number;
  batches: number;
}

export interface ExtractResult {
  index: LangIndex;
  batches: Batch[];
  summary: ExtractSummary[];
}

/** Parte de `extract` sin ficheros: de las cadenas copiadas a índice y lotes. */
export function buildBatches(
  filledByFamily: Record<string, FilledString[]>,
  glossary: Glossary,
  previous: ReadonlyMap<string, string>,
  batchSize: number = BATCH_SIZE,
): ExtractResult {
  const index: LangIndex = {};
  const batches: Batch[] = [];
  const summary: ExtractSummary[] = [];
  for (const family of Object.keys(filledByFamily).sort()) {
    const idx: Record<string, string> = {};
    const texts = new Map<string, string>();
    let keys = 0;
    let kept = 0;
    for (const { key, fr } of filledByFamily[family] as FilledString[]) {
      if (!isTranslatableKey(family, key)) continue;
      keys++;
      if (isKeepAsIs(fr, glossary)) {
        kept++;
        continue;
      }
      const h = textHash(fr);
      const seen = texts.get(h);
      if (seen !== undefined && seen !== fr)
        throw new Error(`${family}: colisión de hash ${h}`);
      texts.set(h, fr);
      idx[key] = h;
    }
    if (keys === 0) continue;
    index[family] = idx;
    const entries = [...texts.entries()];
    const n = Math.max(1, Math.ceil(entries.length / batchSize));
    const per = Math.ceil(entries.length / n);
    let count = 0;
    for (let i = 0; i < entries.length; i += per) {
      const items: BatchItem[] = entries.slice(i, i + per).map(([k, fr]) => ({
        k,
        fr,
        es: previous.get(`${family}\0${k}`) ?? null,
      }));
      const glossaryHints = glossary.terms.filter((g) =>
        items.some((it) => hasWord(it.fr, g.fr)),
      );
      batches.push({
        id: `${family}-${count + 1}`,
        glossary: glossaryHints,
        items,
      });
      count++;
    }
    summary.push({
      family,
      keys,
      unique: entries.length,
      kept,
      batches: count,
    });
  }
  return { index, batches, summary };
}

export interface LangTranslateOpts {
  sub: string | undefined;
  strict?: boolean;
  batchSize?: number;
  /** carpeta de trabajo (pruebas); por defecto las del paquete */
  dir?: {
    batches: string;
    index: string;
    overrides: string;
    manual: string;
    glossary: string;
  };
}

const DEFAULT_DIR = {
  batches: BATCHES_DIR,
  index: INDEX_FILE,
  overrides: OVERRIDES_FILE,
  manual: MANUAL_FILE,
  glossary: GLOSSARY_FILE,
};

/** Cadenas ya traducidas en los lotes existentes, por familia y hash (se conservan al reextraer). */
function previousTranslations(dir: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const b of loadBatches(dir)) {
    const family = b.id.replace(/-\d+$/, "");
    for (const it of b.items)
      if (it.es !== null) m.set(`${family}\0${it.k}`, it.es);
  }
  return m;
}

export function stageLangTranslateExtract(
  paths: PipelinePaths,
  opts: LangTranslateOpts,
): number {
  const dir = opts.dir ?? DEFAULT_DIR;
  const glossary = loadGlossary(dir.glossary);
  const filled: Record<string, FilledString[]> = {};
  for (const family of LANG_TRANSLATE_FAMILIES) {
    const es = loadRawFamily(paths, "es", family);
    const fr = loadRawFamily(paths, "fr", family);
    if (es === null || fr === null) continue;
    filled[family] = collectFilledStrings(es as JsonObject, fr as JsonObject);
  }
  const res = buildBatches(
    filled,
    glossary,
    previousTranslations(dir.batches),
    opts.batchSize,
  );
  ensureDir(dir.batches);
  const keep = new Set(res.batches.map((b) => `${b.id}.json`));
  for (const f of fs.readdirSync(dir.batches)) {
    if (f.endsWith(".json") && !keep.has(f))
      fs.rmSync(path.join(dir.batches, f));
  }
  for (const b of res.batches) {
    fs.writeFileSync(path.join(dir.batches, `${b.id}.json`), batchToJson(b));
  }
  fs.writeFileSync(dir.index, stableStringifyPretty(res.index));
  let keys = 0;
  let unique = 0;
  let kept = 0;
  let nb = 0;
  for (const s of res.summary) {
    console.log(
      `  ${s.family}: ${s.keys} claves de texto, ${s.unique} cadenas únicas, ${s.kept} se dejan igual, ${s.batches} lotes`,
    );
    keys += s.keys;
    unique += s.unique;
    kept += s.kept;
    nb += s.batches;
  }
  console.log(
    `lang-translate extract: ${keys} claves de texto, ${unique} cadenas únicas, ${kept} se dejan igual, ${nb} lotes`,
  );
  return 0;
}

/** Un lote por fichero, una cadena por línea (diffs legibles); los textos se escapan como JSON. */
export function batchToJson(b: Batch): string {
  const lines = b.items.map((it) => `    ${JSON.stringify(it)}`);
  const hints = (b.glossary ?? []).map((g) => `    ${JSON.stringify(g)}`);
  const gl = hints.length > 0 ? `[\n${hints.join(",\n")}\n  ]` : "[]";
  return `{\n  "id": ${JSON.stringify(b.id)},\n  "glossary": ${gl},\n  "items": [\n${lines.join(",\n")}\n  ]\n}\n`;
}

// ---------------------------------------------------------------- merge y cobertura

export interface MergeResult {
  overrides: Overrides;
  /** claves traducidas / claves que hay que traducir */
  filled: number;
  total: number;
  problems: string[];
}

export function mergeTranslations(
  index: LangIndex,
  batches: readonly Batch[],
  manual: Overrides,
): MergeResult {
  const byHash = new Map<string, BatchItem>();
  for (const b of batches) {
    const family = b.id.replace(/-\d+$/, "");
    for (const it of b.items) byHash.set(`${family}\0${it.k}`, it);
  }
  const overrides: Overrides = {};
  const problems: string[] = [];
  let filled = 0;
  let total = 0;
  const put = (family: string, key: string, es: string): void => {
    const fam = overrides[family] ?? {};
    overrides[family] = fam;
    fam[key] = es;
  };
  for (const [family, keys] of Object.entries(index)) {
    for (const [key, hash] of Object.entries(keys)) {
      total++;
      const man = manual[family]?.[key];
      if (man !== undefined) {
        put(family, key, man);
        filled++;
        continue;
      }
      const it = byHash.get(`${family}\0${hash}`);
      if (it === undefined) {
        problems.push(`${family}/${key}: el lote no tiene la cadena ${hash}`);
        continue;
      }
      if (it.es === null) continue;
      const bad = validateTranslation(it.fr, it.es);
      if (bad.length > 0) {
        problems.push(`${family} ${it.k}: ${bad.join("; ")}`);
        continue;
      }
      put(family, key, it.es);
      filled++;
    }
  }
  // Las entradas manuales de claves fuera del índice también se aplican.
  for (const [family, keys] of Object.entries(manual)) {
    for (const [key, es] of Object.entries(keys)) {
      if (index[family]?.[key] === undefined) put(family, key, es);
    }
  }
  return { overrides, filled, total, problems };
}

export function stageLangTranslateMerge(opts: LangTranslateOpts): number {
  const dir = opts.dir ?? DEFAULT_DIR;
  const res = mergeTranslations(
    readJsonFile<LangIndex>(dir.index, {}),
    loadBatches(dir.batches),
    readJsonFile<Overrides>(dir.manual, {}),
  );
  fs.writeFileSync(dir.overrides, stableStringifyPretty(res.overrides));
  for (const p of res.problems.slice(0, 50)) console.error(`  ${p}`);
  console.log(
    `lang-translate merge: ${res.filled}/${res.total} claves con traducción, ${res.problems.length} problemas`,
  );
  return res.problems.length > 0 ? 1 : 0;
}

export interface Coverage {
  filled: number;
  total: number;
  /** claves del índice sin entrada en el fichero de overrides */
  missing: string[];
  byFamily: Record<string, { filled: number; total: number }>;
}

/** Cobertura: cuántas claves del índice tienen traducción en `overrides`. */
export function coverage(index: LangIndex, overrides: Overrides): Coverage {
  const missing: string[] = [];
  const byFamily: Coverage["byFamily"] = {};
  let filled = 0;
  let total = 0;
  for (const [family, keys] of Object.entries(index)) {
    const f = { filled: 0, total: 0 };
    byFamily[family] = f;
    for (const key of Object.keys(keys)) {
      f.total++;
      total++;
      if (overrides[family]?.[key] !== undefined) {
        f.filled++;
        filled++;
      } else missing.push(`${family}/${key}`);
    }
  }
  return { filled, total, missing, byFamily };
}

export interface CheckResult {
  coverage: Coverage;
  glossary: string[];
  marks: string[];
  /** lotes cuyo hash no coincide con el texto francés */
  hashes: string[];
}

/** Comprobaciones sobre los ficheros versionados (no necesita el pack ni `assets-out`). */
export function checkLangTranslate(dir = DEFAULT_DIR): CheckResult {
  const index = readJsonFile<LangIndex>(dir.index, {});
  const overrides = readJsonFile<Overrides>(dir.overrides, {});
  const glossary = loadGlossary(dir.glossary);
  const glossaryBad: string[] = [];
  const marks: string[] = [];
  const hashes: string[] = [];
  for (const b of loadBatches(dir.batches)) {
    for (const it of b.items) {
      if (textHash(it.fr) !== it.k) hashes.push(`${b.id} ${it.k}`);
      if (it.es === null) continue;
      const bad = validateTranslation(it.fr, it.es);
      if (bad.length > 0) marks.push(`${b.id} ${it.k}: ${bad.join("; ")}`);
      for (const g of glossaryViolations(it.fr, it.es, glossary)) {
        glossaryBad.push(`${b.id} ${it.k}: falta «${g.es}» (${g.fr})`);
      }
    }
  }
  return {
    coverage: coverage(index, overrides),
    glossary: glossaryBad,
    marks,
    hashes,
  };
}

export function stageLangTranslateCheck(opts: LangTranslateOpts): number {
  const r = checkLangTranslate(opts.dir ?? DEFAULT_DIR);
  const c = r.coverage;
  console.log(
    `lang-translate: all filled keys have a Spanish override: ${c.filled}/${c.total} (${c.total === 0 ? 100 : ((100 * c.filled) / c.total).toFixed(1)} %)`,
  );
  for (const [f, v] of Object.entries(c.byFamily))
    console.log(`  ${f}: ${v.filled}/${v.total}`);
  const bad = [...r.glossary, ...r.marks, ...r.hashes];
  for (const p of bad.slice(0, 50)) console.error(`  ${p}`);
  console.log(
    `lang-translate: glossary names untouched: ${r.glossary.length} fallos`,
  );
  if (bad.length > 0) return 1;
  if (opts.strict && c.missing.length > 0) {
    console.error(`--strict: faltan ${c.missing.length} claves por traducir`);
    return 1;
  }
  return 0;
}

// ---------------------------------------------------------------- glosario

/** Familias cuyos términos entran siempre en el glosario (los demás, solo si algún texto los usa). */
const ALWAYS = new Set(["classes", "maps", "dungeons"]);

/** Rutas de las que se saca el glosario (nombre propio en francés y en español, mismo id). */
const GLOSSARY_SOURCES: Record<string, RegExp[]> = {
  classes: [/^G\/#\/sn$/],
  maps: [/^MA\/a\/#\/n$/, /^MA\/sa\/#\/n$/],
  monsters: [/^M\/#\/n$/, /^MR\/#\/n$/, /^MSR\/#\/n$/],
  npc: [/^N\/d\/#\/n$/],
  dungeons: [/^DU\/#\/n$/],
  jobs: [/^J\/#\/n$/],
};

function flattenStrings(
  v: Json,
  p: string[] = [],
  out = new Map<string, string>(),
): Map<string, string> {
  if (typeof v === "string") out.set(p.join("/"), v);
  else if (Array.isArray(v))
    for (let i = 0; i < v.length; i++)
      flattenStrings(v[i], [...p, String(i)], out);
  else if (isObject(v))
    for (const [k, x] of Object.entries(v)) flattenStrings(x, [...p, k], out);
  return out;
}

/**
 * Glosario a partir del lang original: pares francés/español de clases, zonas, monstruos, PNJ,
 * mazmorras y oficios con el mismo id en los dos idiomas. Solo entran nombres que empiezan en
 * mayúscula, de 4 letras o más, y los de una sola palabra únicamente si no aparecen en minúscula
 * en el texto francés que se extrae (para no obligar a palabras comunes). Se conservan las
 * entradas de `extra` (a mano) y las que ya había.
 */
export function buildGlossary(
  sources: Record<string, { es: RawLang; fr: RawLang }>,
  frTexts: readonly string[],
  extra: readonly GlossaryTerm[],
): Glossary {
  const lower = new Set<string>();
  for (const t of frTexts)
    for (const w of t.match(/\p{Ll}[\p{L}'’-]*/gu) ?? []) lower.add(w);
  const terms = new Map<string, string>();
  for (const e of extra) terms.set(e.fr, e.es);
  for (const [family, pats] of Object.entries(GLOSSARY_SOURCES)) {
    const src = sources[family];
    if (src === undefined) continue;
    const es = flattenStrings(src.es);
    const fr = flattenStrings(src.fr);
    for (const [key, f] of fr) {
      if (!pats.some((p) => p.test(normalizeKey(key)))) continue;
      const e = es.get(key);
      // El lang es trae nombres «null» (área 48, Frigost): no son traducciones.
      if (
        e === undefined ||
        e.trim() === "" ||
        e.trim() === "null" ||
        f.trim() === ""
      )
        continue;
      const t = f.trim();
      if (t.length < 4 || !/^\p{Lu}/u.test(t) || t.startsWith("/")) continue;
      if (!t.includes(" ") && lower.has(t.toLowerCase())) continue;
      if (/^[\p{Lu}\d\s]+$/u.test(t) && !t.includes(" ")) continue;
      if (!ALWAYS.has(family) && !frTexts.some((x) => hasWord(x, t))) continue;
      if (!terms.has(t)) terms.set(t, e.trim());
    }
  }
  return {
    terms: [...terms.entries()]
      .map(([fr, es]) => ({ fr, es }))
      .sort((a, b) => (a.fr < b.fr ? -1 : a.fr > b.fr ? 1 : 0)),
  };
}

export function stageLangTranslateGlossary(
  paths: PipelinePaths,
  opts: LangTranslateOpts,
): number {
  const dir = opts.dir ?? DEFAULT_DIR;
  const sources: Record<string, { es: RawLang; fr: RawLang }> = {};
  for (const family of Object.keys(GLOSSARY_SOURCES)) {
    const es = loadRawFamily(paths, "es", family);
    const fr = loadRawFamily(paths, "fr", family);
    if (es !== null && fr !== null) sources[family] = { es, fr };
  }
  const frTexts: string[] = [];
  for (const family of LANG_TRANSLATE_FAMILIES) {
    const es = loadRawFamily(paths, "es", family);
    const fr = loadRawFamily(paths, "fr", family);
    if (es === null || fr === null) continue;
    for (const f of collectFilledStrings(es as JsonObject, fr as JsonObject)) {
      if (isTranslatableKey(family, f.key)) frTexts.push(f.fr);
    }
  }
  const previous = loadGlossary(dir.glossary);
  const manual = previous.terms.filter((t) => previous.manual?.includes(t.fr));
  const g = buildGlossary(sources, frTexts, manual);
  ensureDir(path.dirname(dir.glossary));
  fs.writeFileSync(
    dir.glossary,
    stableStringifyPretty({ manual: previous.manual ?? [], terms: g.terms }),
  );
  console.log(`lang-translate glossary: ${g.terms.length} términos`);
  return 0;
}

export function stageLangTranslate(
  paths: PipelinePaths,
  opts: LangTranslateOpts,
): number {
  switch (opts.sub) {
    case "extract":
      return stageLangTranslateExtract(paths, opts);
    case "merge":
      return stageLangTranslateMerge(opts);
    case "check":
      return stageLangTranslateCheck(opts);
    case "glossary":
      return stageLangTranslateGlossary(paths, opts);
    default:
      console.error(
        "uso: pnpm pipeline lang-translate <extract|merge|check|glossary> [--strict] [--batch-size N]",
      );
      return 2;
  }
}

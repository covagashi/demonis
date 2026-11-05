import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { PipelinePaths } from "../config";
import { ensureDir } from "../util/fs";
import { sha1, sha1File } from "../util/hash";
import { stableStringify } from "../util/json";
import { runPool } from "../util/pool";
import { StageCache, writeDataSummary, writeSources } from "./common";
import {
  applyFixes,
  applyOverrides,
  loadFixes,
  loadOverrides,
} from "./lang-overrides";
import type { LangItem, LangResult } from "./lang-worker";

const WORKER = fileURLToPath(new URL("./lang-worker.ts", import.meta.url));

/** Idiomas que se convierten por defecto; los demás con `--langs all`. */
export const DEFAULT_LANGS = ["es", "fr"] as const;

export interface LangFamilyEntry {
  /** Claves que no trae el idioma y se copiaron del francés (`fillMissing`). */
  filledFromFr?: number;
  /** De ellas, cadenas que `lang-es-overrides.json` sustituyó por su traducción. */
  translated?: number;
  /** Claves que el español trae en francés, corregidas con `lang-es-fixes.json` (sprint 46). */
  fixed?: number;
  version: number;
  sourceSwf: string;
  sourceSha1: string;
  jsonSha1: string;
  bytes: number;
}

export interface LangManifest {
  lang: string;
  generatedFrom: string;
  families: Record<string, LangFamilyEntry>;
}

export interface LangOpts {
  jobs: number;
  /** "all" o lista separada por comas; por defecto es,fr */
  langs?: string | undefined;
}

export interface LangStageResult {
  code: number;
  /** familias convertidas por idioma */
  counts: Record<string, number>;
  errors: string[];
  bytes: Record<string, number>;
}

interface CacheEntry {
  sha1: string;
  jsonSha1: string;
  bytes: number;
}

export interface VersionEntry {
  family: string;
  lang: string;
  version: number;
}

/** Interpreta `versions_<idioma>.txt` (`&f=<familia>,<idioma>,<versión>|...`). */
export function parseVersions(text: string, lang: string): VersionEntry[] {
  const t = text.trim();
  if (!t.startsWith("&f=")) {
    throw new Error(`versions_${lang}.txt no empieza por "&f="`);
  }
  const out: VersionEntry[] = [];
  for (const e of t.slice(3).split("|")) {
    if (e === "") continue;
    const [family, l, v, ...rest] = e.split(",");
    // El idioma de la entrada puede no ser el del fichero: en el pack 1.8.102 versions_es.txt
    // apunta a los ficheros en inglés (`resolveLangSwf` decide cuál se convierte).
    if (
      family === undefined ||
      family === "" ||
      l === undefined ||
      !/^[a-z]+$/.test(l) ||
      v === undefined ||
      !/^\d+$/.test(v) ||
      rest.length > 0
    ) {
      throw new Error(`versions_${lang}.txt: entrada inválida "${e}"`);
    }
    out.push({ family, lang: l, version: Number(v) });
  }
  return out;
}

/**
 * Fichero que se convierte para una entrada de `versions_<lang>.txt`. Si la entrada es de otro
 * idioma (pack 1.8.102), el `<familia>_<lang>_<v>.swf` de versión más alta que exista; si no hay
 * ninguno, el que pide la entrada. Decisión del usuario del 20-oct-2026.
 */
export function resolveLangSwf(
  entry: VersionEntry,
  lang: string,
  files: readonly string[],
): { file: string; version: number } {
  const exact = {
    file: `${entry.family}_${entry.lang}_${entry.version}.swf`,
    version: entry.version,
  };
  if (entry.lang === lang) return exact;
  const prefix = `${entry.family}_${lang}_`;
  let best: { file: string; version: number } | null = null;
  for (const f of files) {
    if (!f.startsWith(prefix) || !f.endsWith(".swf")) continue;
    const v = f.slice(prefix.length, -".swf".length);
    if (!/^\d+$/.test(v)) continue;
    const version = Number(v);
    if (best === null || version > best.version) best = { file: f, version };
  }
  return best ?? exact;
}

type JsonObject = { [k: string]: unknown };
const isObject = (v: unknown): v is JsonObject =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Añade a `target` las claves de `source` que no tiene, bajando por los objetos anidados; las
 * listas y los valores que ya existen no se tocan. Devuelve cuántas claves se añadieron.
 * Decisión del usuario del 21-oct-2026: el contenido propio de Demonis solo viene en el lang
 * francés y entra así en el español; la traducción con Haiku es deuda del sprint 32.
 */
export function fillMissing(target: JsonObject, source: JsonObject): number {
  let added = 0;
  for (const [k, v] of Object.entries(source)) {
    if (!(k in target)) {
      target[k] = v;
      added++;
    } else {
      const t = target[k];
      if (isObject(t) && isObject(v)) added += fillMissing(t, v);
    }
  }
  return added;
}

/** Idiomas con `versions_<idioma>.txt` en RC/data/lang, en orden alfabético. */
export function availableLangs(paths: PipelinePaths): string[] {
  return fs
    .readdirSync(path.join(paths.rc, "data", "lang"))
    .map((f) => /^versions_([a-z]+)\.txt$/.exec(f)?.[1])
    .filter((l): l is string => l !== undefined)
    .sort();
}

export function selectLangs(
  paths: PipelinePaths,
  langs: string | undefined,
): string[] {
  const avail = availableLangs(paths);
  if (langs === "all") return avail;
  const want = langs ? langs.split(",").filter(Boolean) : [...DEFAULT_LANGS];
  for (const l of want) {
    if (!avail.includes(l)) {
      throw new Error(
        `idioma desconocido: ${l} (disponibles: ${avail.join(", ")})`,
      );
    }
  }
  return want;
}

/**
 * Etapa data-lang: convierte las familias de cada idioma, según el `.txt` de
 * versiones (manda sobre versions.swf), a `OUT/lang/<idioma>/<familia>.json`,
 * escribe `manifest.json` por idioma y `BUILD/lang-coverage.json`.
 */
export async function stageDataLang(
  paths: PipelinePaths,
  opts: LangOpts,
): Promise<LangStageResult> {
  const langs = selectLangs(paths, opts.langs);
  const langDir = path.join(paths.rc, "data", "lang");
  const cacheDir = path.join(paths.cache, "data-lang");
  const cache = new StageCache<CacheEntry>(cacheDir);
  const sources: Record<string, string> = {};
  const errors: string[] = [];

  // cobertura: familias de cada idioma (se leen los 7 .txt aunque no se conviertan)
  const familiesOf: Record<string, string[]> = {};
  for (const l of availableLangs(paths)) {
    familiesOf[l] = parseVersions(
      fs.readFileSync(path.join(langDir, `versions_${l}.txt`), "utf8"),
      l,
    ).map((e) => e.family);
  }

  interface Pending {
    lang: string;
    family: string;
    version: number;
    item: LangItem;
    outRel: string;
    srcSha1: string;
  }
  const pending: Pending[] = [];
  const manifests: Record<string, LangManifest> = {};
  const hits: { lang: string; family: string; entry: CacheEntry }[] = [];
  const keys = new Set<string>();
  const counts: Record<string, number> = {};
  const bytes: Record<string, number> = {};

  for (const lang of langs) {
    const txtRel = `data/lang/versions_${lang}.txt`;
    const txtAbs = path.join(paths.rc, ...txtRel.split("/"));
    sources[txtRel] = await sha1File(txtAbs);
    const entries = parseVersions(fs.readFileSync(txtAbs, "utf8"), lang);
    manifests[lang] = {
      lang,
      generatedFrom: `versions_${lang}.txt`,
      families: {},
    };
    counts[lang] = 0;
    bytes[lang] = 0;
    ensureDir(path.join(paths.out, "lang", lang));
    // ficheros que sobran de ejecuciones anteriores
    const expected = new Set(entries.map((e) => `${e.family}.json`));
    expected.add("manifest.json");
    for (const f of fs.readdirSync(path.join(paths.out, "lang", lang))) {
      if (!expected.has(f)) {
        fs.rmSync(path.join(paths.out, "lang", lang, f), { force: true });
      }
    }

    const swfFiles = fs.readdirSync(path.join(langDir, "swf"));
    for (const entry of entries) {
      const { file: swfName, version } = resolveLangSwf(entry, lang, swfFiles);
      const e = { ...entry, version };
      const rel = `data/lang/swf/${swfName}`;
      const abs = path.join(paths.rc, ...rel.split("/"));
      if (!fs.existsSync(abs)) {
        errors.push(`${rel}: no existe (lo pide ${txtRel})`);
        continue;
      }
      const srcSha1 = await sha1File(abs);
      sources[rel] = srcSha1;
      const outRel = `lang/${lang}/${e.family}.json`;
      const outAbs = path.join(paths.out, ...outRel.split("/"));
      keys.add(outRel);
      const cached = cache.get(outRel, srcSha1);
      if (
        cached &&
        fs.existsSync(outAbs) &&
        (await sha1File(outAbs)) === cached.jsonSha1
      ) {
        hits.push({ lang, family: e.family, entry: cached });
        manifests[lang].families[e.family] = {
          version: e.version,
          sourceSwf: swfName,
          sourceSha1: srcSha1,
          jsonSha1: cached.jsonSha1,
          bytes: cached.bytes,
        };
        counts[lang] = (counts[lang] ?? 0) + 1;
        bytes[lang] = (bytes[lang] ?? 0) + cached.bytes;
        continue;
      }
      pending.push({
        lang,
        family: e.family,
        version: e.version,
        item: { abs, rel, outAbs },
        outRel,
        srcSha1,
      });
    }
  }

  const results = await runPool<LangItem, LangResult>(
    pending.map((p) => p.item),
    WORKER,
    opts.jobs,
  );
  pending.forEach((p, i) => {
    const r = results[i] as LangResult;
    if (!r.ok) {
      errors.push(r.error);
      return;
    }
    cache.set(p.outRel, {
      sha1: p.srcSha1,
      jsonSha1: r.jsonSha1,
      bytes: r.bytes,
    });
    const m = manifests[p.lang];
    if (m) {
      m.families[p.family] = {
        version: p.version,
        sourceSwf: path.posix.basename(p.item.rel),
        sourceSha1: p.srcSha1,
        jsonSha1: r.jsonSha1,
        bytes: r.bytes,
      };
    }
    counts[p.lang] = (counts[p.lang] ?? 0) + 1;
    bytes[p.lang] = (bytes[p.lang] ?? 0) + r.bytes;
  });

  // Español: las claves que solo trae el francés (contenido de Demonis) se copian en francés.
  const filled: Record<string, number> = {};
  const overrides = loadOverrides();
  const fixes = loadFixes();
  let translatedTotal = 0;
  let fixedTotal = 0;
  const es = manifests.es;
  const fr = manifests.fr;
  if (es !== undefined && fr !== undefined) {
    for (const [family, entry] of Object.entries(es.families)) {
      if (fr.families[family] === undefined) continue;
      const esAbs = path.join(paths.out, "lang", "es", `${family}.json`);
      const frAbs = path.join(paths.out, "lang", "fr", `${family}.json`);
      const target = JSON.parse(fs.readFileSync(esAbs, "utf8")) as JsonObject;
      const frData = JSON.parse(fs.readFileSync(frAbs, "utf8")) as JsonObject;
      const added = fillMissing(target, frData);
      // Traducciones de `lang-es-overrides.json` (etapa lang-translate): solo donde sigue el francés.
      const translated =
        added > 0 ? applyOverrides(target, frData, overrides[family]) : 0;
      // Correcciones de `lang-es-fixes.json`: claves que el lang español ya trae, pero en francés.
      const fixed = applyFixes(target, fixes[family]);
      if (added === 0 && fixed === 0) continue;
      if (translated > 0) entry.translated = translated;
      if (fixed > 0) entry.fixed = fixed;
      translatedTotal += translated;
      fixedTotal += fixed;
      const buf = Buffer.from(stableStringify(target), "utf8");
      fs.writeFileSync(esAbs, buf);
      entry.jsonSha1 = sha1(buf);
      bytes.es = (bytes.es ?? 0) - entry.bytes + buf.length;
      entry.bytes = buf.length;
      if (added > 0) entry.filledFromFr = added;
      // La caché sigue apuntando a la salida sin completar: la familia se reconvierte en cada
      // pasada (poco más de un minuto) y el recuento de claves añadidas no se pierde.
      filled[family] = added;
    }
  }

  for (const lang of langs) {
    const m = manifests[lang];
    if (m) {
      fs.writeFileSync(
        path.join(paths.out, "lang", lang, "manifest.json"),
        stableStringify(m),
      );
    }
  }

  // cobertura: familias que faltan en cada idioma y existen en fr
  const all = new Set(Object.values(familiesOf).flat());
  const coverage: Record<string, { missing: string[]; fromFr: string[] }> = {};
  for (const l of Object.keys(familiesOf).sort()) {
    if (l === "fr") continue;
    const have = new Set(familiesOf[l]);
    const missing = [...all].filter((f) => !have.has(f)).sort();
    const fr = new Set(familiesOf.fr ?? []);
    coverage[l] = { missing, fromFr: missing.filter((f) => fr.has(f)) };
  }
  ensureDir(paths.build);
  fs.writeFileSync(
    path.join(paths.build, "lang-coverage.json"),
    stableStringify(coverage),
  );

  cache.save();
  writeSources(cacheDir, sources);
  const lines = ["lang:"];
  for (const l of langs) {
    lines.push(`  ${l}: ${counts[l]} familias, ${bytes[l]} bytes de JSON`);
  }
  if (translatedTotal > 0) {
    lines.push(
      `  de ellas traducidas con lang-es-overrides.json: ${translatedTotal}`,
    );
  }
  if (fixedTotal > 0) {
    lines.push(`  corregidas con lang-es-fixes.json: ${fixedTotal}`);
  }
  const filledTotal = Object.values(filled).reduce((a, b) => a + b, 0);
  if (filledTotal > 0) {
    lines.push(
      `  es completado con fr: ${filledTotal} claves en ${Object.keys(filled).length} familias (${Object.entries(
        filled,
      )
        .map(([k, v]) => `${k} ${v}`)
        .join(", ")})`,
    );
  }
  writeDataSummary(paths, "data-lang", lines);

  const summary = langs.map((l) => `${l}=${counts[l]}`).join(" ");
  console.log(
    `data-lang: ${summary}, ${pending.length} convertidas, ${hits.length} de caché, ${errors.length} errores`,
  );
  for (const e of errors.slice(0, 10)) console.error(`  ${e}`);
  return { code: errors.length > 0 ? 1 : 0, counts, errors, bytes };
}

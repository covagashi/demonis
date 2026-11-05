import fs from "node:fs";
import path from "node:path";

import { PIPELINE_DIR, type PipelinePaths, ROOT } from "../config";
import { toRel, walk } from "../util/fs";
import {
  addLangPairs,
  detectFrench,
  type FrenchDictionary,
  type FrenchExceptions,
  type FrenchHit,
  isException,
  NO_EXCEPTIONS,
} from "./french";
import { buildLangMap, loadTable, Translator } from "./table";

/**
 * Etapa `textos-frances` (sprint 46, T1): inventario del texto en francés que puede ver el jugador.
 * Recorre `OUT/demonis/**\/*.json`, el lang `es` y los literales de `server/game/src` y escribe
 * `docs/textos-frances.md` con el recuento por origen y una muestra de cada fichero.
 */

export const EXCEPTIONS_FILE = path.join(
  PIPELINE_DIR,
  "i18n",
  "french-exceptions.json",
);

/** Claves de los JSON de `demonis/` que no son texto para el jugador (rutas, códigos, índices). */
const SKIP_KEYS = new Set([
  "fold",
  "icon",
  "portrait",
  "assetKey",
  "generated",
  "file",
  "path",
  "image",
  "sha1",
  "key",
  "slug",
  // tipo de localización del bestiario (`region`, `zone`): código
  "kind",
  // celdas codificadas de los mapas del lang (`MA/m/<id>/p1`)
  "p1",
  "p2",
]);

export type FrenchFinding = {
  origin: "demonis" | "lang" | "server";
  /** fichero relativo a la raíz del monorepo */
  file: string;
  /** ruta JSON (`a/b/0`) o línea del fuente */
  where: string;
  text: string;
  hit: FrenchHit;
};

export function loadExceptions(
  file: string = EXCEPTIONS_FILE,
): FrenchExceptions {
  if (!fs.existsSync(file)) return NO_EXCEPTIONS;
  const raw = JSON.parse(fs.readFileSync(file, "utf8")) as {
    texts?: string[];
    names?: string[];
  };
  return {
    texts: new Set((raw.texts ?? []).map((t) => t.trim())),
    // Los largos primero: «Santuario de Qu'Tan» antes que «Qu'Tan».
    names: [...(raw.names ?? [])].sort((a, b) => b.length - a.length),
  };
}

/**
 * Traductor de una tabla `i18n/<nombre>.es.json` con el diccionario y las excepciones del detector;
 * con `langFamilies`, las traducciones oficiales de esas familias del lang cubren lo que la tabla no trae.
 */
export function makeTranslator(
  name: string,
  langRoot: string,
  langFamilies: readonly string[] = [],
): Translator {
  return new Translator(
    name,
    loadTable(name),
    buildDictionary(langRoot),
    langFamilies.length > 0 ? buildLangMap(langRoot, langFamilies) : undefined,
    loadExceptions(),
  );
}

/** Diccionario fr -> es del lang (familias que comparten clave en los dos idiomas). */
export function buildDictionary(langRoot: string): FrenchDictionary {
  const out = new Set<string>();
  const official = new Set<string>();
  const frDir = path.join(langRoot, "fr");
  const esDir = path.join(langRoot, "es");
  if (!fs.existsSync(frDir) || !fs.existsSync(esDir)) return out;
  for (const f of fs.readdirSync(frDir).sort()) {
    if (!f.endsWith(".json")) continue;
    const esFile = path.join(esDir, f);
    if (!fs.existsSync(esFile)) continue;
    const es = JSON.parse(fs.readFileSync(esFile, "utf8")) as unknown;
    addLangPairs(
      JSON.parse(fs.readFileSync(path.join(frDir, f), "utf8")),
      es,
      out,
    );
    for (const { text } of jsonStrings(es))
      official.add(text.trim().toLowerCase());
  }
  // Un texto que en otra clave es el español oficial («Elixir pandawa», «Inferno») no delata nada.
  for (const t of official) out.delete(t);
  return out;
}

const looksLikeCode = (s: string): boolean =>
  s.trim() === "" ||
  /^[\w./:-]+\.(png|webp|svg|json|swf|mp3)$/i.test(s) ||
  /^https?:\/\//.test(s) ||
  // códigos en mayúsculas (`LUCRUM`, `ENUTROF`): familias de tónicos, claves internas
  /^[A-Z][A-Z0-9_]+$/.test(s) ||
  !/\p{L}{2}/u.test(s);

/** Cadenas de un JSON con su ruta, saltando las claves de `SKIP_KEYS`. */
export function* jsonStrings(
  v: unknown,
  at = "",
): Generator<{ where: string; text: string }> {
  if (typeof v === "string") {
    if (!looksLikeCode(v)) yield { where: at, text: v };
    return;
  }
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) yield* jsonStrings(v[i], `${at}/${i}`);
    return;
  }
  if (typeof v === "object" && v !== null) {
    for (const [k, x] of Object.entries(v)) {
      if (SKIP_KEYS.has(k)) continue;
      yield* jsonStrings(x, at === "" ? k : `${at}/${k}`);
    }
  }
}

/** Hallazgos en los JSON de un árbol (`OUT/demonis`). */
export function scanJsonTree(
  dir: string,
  base: string,
  dictionary: FrenchDictionary,
  exceptions: FrenchExceptions,
  origin: FrenchFinding["origin"],
): FrenchFinding[] {
  const out: FrenchFinding[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const file of walk(dir)) {
    if (!file.endsWith(".json")) continue;
    const json = JSON.parse(fs.readFileSync(file, "utf8")) as unknown;
    for (const { where, text } of jsonStrings(json)) {
      if (isException(text, exceptions)) continue;
      const hit = detectFrench(text, dictionary, exceptions);
      if (hit) out.push({ origin, file: toRel(file, base), where, text, hit });
    }
  }
  return out;
}

/** Literales de cadena de Kotlin (`"..."`, sin plantillas multilínea) con su línea. */
export function* kotlinStrings(
  src: string,
): Generator<{ line: number; text: string }> {
  const lines = src.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i] as string;
    const t = l.trimStart();
    if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*")) continue;
    for (const m of l.matchAll(/"((?:[^"\\]|\\.)*)"/g)) {
      const text = m[1] as string;
      if (!looksLikeCode(text)) yield { line: i + 1, text };
    }
  }
}

export function scanKotlin(
  dir: string,
  base: string,
  exceptions: FrenchExceptions,
): FrenchFinding[] {
  const out: FrenchFinding[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const file of walk(dir)) {
    if (!file.endsWith(".kt")) continue;
    for (const { line, text } of kotlinStrings(fs.readFileSync(file, "utf8"))) {
      if (isException(text, exceptions)) continue;
      // Sin diccionario: los literales del servidor no son nombres del lang.
      const hit = detectFrench(text, undefined, exceptions);
      if (hit)
        out.push({
          origin: "server",
          file: toRel(file, base),
          where: String(line),
          text,
          hit,
        });
    }
  }
  return out;
}

/** Hallazgos del lang `es`: solo las marcas (el diccionario sale de él mismo). */
export function scanLang(
  langEs: string,
  base: string,
  exceptions: FrenchExceptions,
): FrenchFinding[] {
  const out: FrenchFinding[] = [];
  if (!fs.existsSync(langEs)) return out;
  for (const f of fs.readdirSync(langEs).sort()) {
    if (!f.endsWith(".json") || f === "manifest.json") continue;
    const file = path.join(langEs, f);
    const json = JSON.parse(fs.readFileSync(file, "utf8")) as unknown;
    for (const { where, text } of jsonStrings(json)) {
      if (isException(text, exceptions)) continue;
      const hit = detectFrench(text, undefined, exceptions);
      if (hit)
        out.push({ origin: "lang", file: toRel(file, base), where, text, hit });
    }
  }
  return out;
}

export function collectFrench(paths: PipelinePaths): FrenchFinding[] {
  const monorepo = path.resolve(ROOT, "..");
  const exceptions = loadExceptions();
  const langRoot = path.join(paths.out, "lang");
  const dictionary = buildDictionary(langRoot);
  return [
    ...scanJsonTree(
      path.join(paths.out, "demonis"),
      monorepo,
      dictionary,
      exceptions,
      "demonis",
    ),
    ...scanLang(path.join(langRoot, "es"), monorepo, exceptions),
    ...scanKotlin(
      path.join(monorepo, "server", "game", "src"),
      monorepo,
      exceptions,
    ),
  ];
}

const ORIGIN_TITLE: Record<FrenchFinding["origin"], string> = {
  demonis:
    "Datos de Demonis (`assets-out/demonis`, publicados en `assets-web/demonis`)",
  lang: "Lang `es` (`assets-out/lang/es`)",
  server: "Literales del game (`server/game/src`)",
};

const cell = (s: string): string =>
  s.replace(/\|/g, "\\|").replace(/\n/g, " ").slice(0, 110);

export function renderReport(findings: FrenchFinding[]): string {
  const lines: string[] = [
    "# Textos en francés",
    "",
    "Inventario del sprint 46 (T1). Lo genera `pnpm pipeline textos-frances`; no se edita a mano.",
    "Detector: `tools/pipeline/src/i18n/french.ts` (palabras y letras del francés, y textos del lang",
    "francés con traducción oficial distinta). Excepciones: `tools/pipeline/i18n/french-exceptions.json`.",
    "",
    "## Recuento",
    "",
    "| Origen | Cadenas | Ficheros |",
    "|---|---:|---:|",
  ];
  const origins = ["demonis", "lang", "server"] as const;
  for (const o of origins) {
    const f = findings.filter((x) => x.origin === o);
    lines.push(
      `| ${ORIGIN_TITLE[o]} | ${f.length} | ${new Set(f.map((x) => x.file)).size} |`,
    );
  }
  lines.push(`| Total | ${findings.length} | |`, "");
  for (const o of origins) {
    const f = findings.filter((x) => x.origin === o);
    lines.push(`## ${ORIGIN_TITLE[o]}`, "");
    if (f.length === 0) {
      lines.push("Nada en francés.", "");
      continue;
    }
    const byFile = new Map<string, FrenchFinding[]>();
    for (const x of f) {
      const l = byFile.get(x.file) ?? [];
      l.push(x);
      byFile.set(x.file, l);
    }
    // Los árboles con miles de ficheros iguales (un monstruo por fichero) se agrupan por carpeta.
    const groups = new Map<string, FrenchFinding[]>();
    for (const [file, l] of byFile) {
      const key = byFile.size > 40 ? `${path.posix.dirname(file)}/` : file;
      groups.set(key, [...(groups.get(key) ?? []), ...l]);
    }
    lines.push("| Fichero | Cadenas | Muestra |", "|---|---:|---|");
    for (const [key, l] of [...groups].sort(
      (a, b) => b[1].length - a[1].length,
    )) {
      const sample = l[0] as FrenchFinding;
      lines.push(
        `| \`${key}\` | ${l.length} | \`${cell(sample.where)}\`: ${cell(sample.text)} |`,
      );
    }
    lines.push("");
  }
  return lines.join("\n");
}

export async function stageTextosFrances(
  paths: PipelinePaths,
): Promise<{ code: number; findings: number }> {
  const findings = collectFrench(paths);
  const report = path.join(ROOT, "docs", "textos-frances.md");
  fs.writeFileSync(report, renderReport(findings));
  const by = (o: string) => findings.filter((f) => f.origin === o).length;
  console.log(
    `textos-frances: ${findings.length} cadenas (demonis ${by("demonis")}, lang ${by("lang")}, server ${by("server")}) -> ${toRel(report, ROOT)}`,
  );
  return { code: 0, findings: findings.length };
}

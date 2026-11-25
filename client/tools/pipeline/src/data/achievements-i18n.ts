import fs from "node:fs";
import path from "node:path";

import { type PipelinePaths, ROOT } from "../config";
import { loadTable, type TranslationTable, toPattern } from "../i18n/table";
import { ensureDir } from "../util/fs";
import { stableStringify, stableStringifyPretty } from "../util/json";

/**
 * Textos de los logros de Demonis en español (sprint 63, T8). El servidor manda los nombres, las
 * descripciones, las categorías y las etiquetas de los objetivos tal como vienen en
 * `02-game/achievements/catalog.json`, en francés; el cliente los cambia por los de este fichero.
 *
 * Cada texto se resuelve, por orden:
 *
 * 1. `categories` y `names` de `tools/pipeline/i18n/demonis-achievements.es.json`: el texto entero.
 * 2. `templates`: plantillas con números (`#1`, `#2`...) y huecos de nombre (`{n}`, `{m}`). El hueco
 *    se rellena con el nombre en español: el del lang por id si el texto es el nombre francés de la
 *    entidad del objetivo (monstruo, oficio, subárea), si no el del lang por texto, si no el de
 *    `names` o el nombre ya traducido de otro logro (los metalogros citan logros por su nombre).
 * 3. Un texto con varias líneas o varias frases se traduce por partes.
 *
 * Lo que no se resuelve no se adivina: queda en `missing` y la etapa falla.
 */

export const ACHIEVEMENTS_TABLE = "demonis-achievements";

export interface CatalogObjective {
  type: string;
  target: number;
  count: number;
  label: string;
}

export interface CatalogEntry {
  id: number;
  name: string;
  description: string;
  category: string;
  objectives: CatalogObjective[];
}

/** Salida de la etapa (`OUT/demonis/achievements/texts.es.json`). */
export interface AchievementTexts {
  /** Categoría francesa -> española. */
  categories: Record<string, string>;
  /** Nombre, descripción o etiqueta francesa -> española. */
  texts: Record<string, string>;
  /**
   * Términos para la búsqueda (francés -> español, como `categories` y `texts`): nombres resueltos
   * en los huecos, nombres de logro, categorías y la sección `search` de la tabla. El servidor
   * busca sobre el francés; el cliente traduce la consulta buscando en los valores españoles.
   */
  terms: Record<string, string>;
}

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Rec) : {};
const nameOf = (v: unknown): string | null => {
  const n = rec(v).n;
  return typeof n === "string" && n !== "" && n !== "null" ? n : null;
};

/** Nombres del lang por familia: id -> nombre, en francés y en español. */
export interface LangNames {
  fr: Map<string, Map<number, string>>;
  es: Map<string, Map<number, string>>;
}

const FAMILIES: Record<string, (lang: Rec) => Rec> = {
  monster: (l) => rec(l.M),
  job: (l) => rec(l.J),
  subarea: (l) => rec(rec(l.MA).sa),
  area: (l) => rec(rec(l.MA).a),
};
const FILE_OF: Record<string, string> = {
  monster: "monsters",
  job: "jobs",
  subarea: "maps",
  area: "maps",
};

export function readLangNames(langRoot: string): LangNames {
  const out: LangNames = { fr: new Map(), es: new Map() };
  for (const locale of ["fr", "es"] as const) {
    const cache = new Map<string, Rec>();
    for (const [family, pick] of Object.entries(FAMILIES)) {
      const fileName = FILE_OF[family] ?? family;
      let lang = cache.get(fileName);
      if (lang === undefined) {
        const file = path.join(langRoot, locale, `${fileName}.json`);
        lang = fs.existsSync(file)
          ? rec(JSON.parse(fs.readFileSync(file, "utf8")))
          : {};
        cache.set(fileName, lang);
      }
      const names = new Map<number, string>();
      for (const [id, v] of Object.entries(pick(lang))) {
        const n = nameOf(v);
        if (n !== null) names.set(Number(id), n.trim());
      }
      out[locale].set(family, names);
    }
  }
  return out;
}

/** Familia del lang de la entidad de un objetivo (`null` si no tiene). */
function familyOf(type: string): string | null {
  switch (type) {
    case "MONSTER":
    case "BOSS":
    case "CHALLENGE_MONSTER":
      return "monster";
    case "JOB":
      return "job";
    case "EXPLORE":
      return "subarea";
    default:
      return null;
  }
}

const fold = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\s+/g, " ")
    .trim();

const escapeRe = (s: string): string =>
  s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

interface Template {
  re: RegExp;
  /** Huecos en orden de aparición: `n`, `m`... o `#1`, `#2`... */
  slots: string[];
  es: string;
}

function compileTemplate(fr: string, es: string): Template {
  const slots: string[] = [];
  let source = "";
  const token = /\{([a-z])\}|#(\d)/g;
  let last = 0;
  for (let m = token.exec(fr); m !== null; m = token.exec(fr)) {
    source += escapeRe(fr.slice(last, m.index));
    if (m[1] !== undefined) {
      slots.push(m[1]);
      source += "(.+?)";
    } else {
      slots.push(`#${m[2]}`);
      source += "(\\d+(?:[.,]\\d+)?)";
    }
    last = m.index + m[0].length;
  }
  source += escapeRe(fr.slice(last));
  return { re: new RegExp(`^${source}$`, "u"), slots, es };
}

export class AchievementLocalizer {
  private readonly categories: Record<string, string>;
  private readonly names: Record<string, string>;
  private readonly templates: Template[];
  /** Nombre francés plegado -> español, de todas las familias del lang. */
  private readonly langByText = new Map<string, string>();
  /** Nombre francés de cada logro -> su id (para los metalogros). */
  private readonly achievementByName = new Map<string, CatalogEntry>();
  private readonly nameCache = new Map<number, string | null>();
  readonly missing = new Map<string, Set<string>>();
  /** Francés -> español de lo resuelto (`terms` de la salida). */
  private readonly terms = new Map<string, string>();
  private readonly search: Record<string, string>;
  readonly used = new Map<string, Set<string>>();

  constructor(
    private readonly entries: readonly CatalogEntry[],
    private readonly lang: LangNames,
    table: TranslationTable = loadTable(ACHIEVEMENTS_TABLE),
  ) {
    this.categories = table.categories ?? {};
    this.names = table.names ?? {};
    this.search = table.search ?? {};
    this.templates = Object.entries(table.templates ?? {}).map(([fr, es]) =>
      compileTemplate(fr, es),
    );
    for (const family of Object.keys(FAMILIES)) {
      const fr = lang.fr.get(family) ?? new Map<number, string>();
      const es = lang.es.get(family) ?? new Map<number, string>();
      for (const [id, n] of fr) {
        const e = es.get(id);
        if (e !== undefined && !this.langByText.has(fold(n))) {
          this.langByText.set(fold(n), e);
        }
      }
    }
    for (const e of entries) {
      if (!this.achievementByName.has(fold(e.name))) {
        this.achievementByName.set(fold(e.name), e);
      }
    }
  }

  private mark(section: string, key: string): void {
    const s = this.used.get(section) ?? new Set();
    s.add(key);
    this.used.set(section, s);
  }

  private miss(section: string, text: string): void {
    const s = this.missing.get(section) ?? new Set();
    s.add(text);
    this.missing.set(section, s);
  }

  get missingCount(): number {
    let n = 0;
    for (const s of this.missing.values()) n += s.size;
    return n;
  }

  category(text: string): string | null {
    const es = this.categories[text.trim()];
    if (es !== undefined) {
      this.mark("categories", text.trim());
      return es;
    }
    this.miss("categories", text.trim());
    return null;
  }

  /** Nombre propio en español (hueco de plantilla); `null` si no se sabe. */
  private name(
    text: string,
    objectives: readonly CatalogObjective[],
  ): string | null {
    const es = this.nameOf(text, objectives);
    const fr = text.trim();
    if (es !== null && !this.terms.has(fr)) this.terms.set(fr, es);
    return es;
  }

  private nameOf(
    text: string,
    objectives: readonly CatalogObjective[],
  ): string | null {
    const core = text.trim();
    const exact = this.names[core];
    if (exact !== undefined) {
      this.mark("names", core);
      return exact;
    }
    for (const o of objectives) {
      const family = familyOf(o.type);
      if (family === null) continue;
      const fr = this.lang.fr.get(family)?.get(o.target);
      const es = this.lang.es.get(family)?.get(o.target);
      if (fr !== undefined && es !== undefined && fold(fr) === fold(core)) {
        return es;
      }
    }
    const byText = this.langByText.get(fold(core));
    if (byText !== undefined) return byText;
    const other = this.achievementByName.get(fold(core));
    if (other !== undefined) return this.achievementName(other);
    return null;
  }

  private achievementName(e: CatalogEntry): string | null {
    if (this.nameCache.has(e.id)) return this.nameCache.get(e.id) ?? null;
    this.nameCache.set(e.id, null); // ciclos
    const es = this.resolve(e.name, e.objectives, false);
    this.nameCache.set(e.id, es);
    return es;
  }

  private template(
    text: string,
    objectives: readonly CatalogObjective[],
  ): string | null {
    for (const t of this.templates) {
      const m = t.re.exec(text);
      if (m === null) continue;
      const values = new Map<string, string>();
      let ok = true;
      t.slots.forEach((slot, i) => {
        const raw = m[i + 1] ?? "";
        if (slot.startsWith("#")) {
          values.set(slot, raw);
          return;
        }
        const es = this.name(raw, objectives);
        if (es === null) ok = false;
        else values.set(slot, es);
      });
      if (!ok) continue;
      this.mark("templates", t.re.source);
      return t.es.replace(
        /\{([a-z])\}|#(\d)/g,
        (all, n?: string, d?: string) =>
          n !== undefined
            ? (values.get(n) ?? all)
            : (values.get(`#${d}`) ?? all),
      );
    }
    return null;
  }

  /**
   * Traducción de `text` o `null`. Con `split`, un texto de varias líneas o frases se traduce por
   * partes; los fallos se apuntan solo en la llamada de arriba (`translate`).
   */
  private resolve(
    text: string,
    objectives: readonly CatalogObjective[],
    split: boolean,
  ): string | null {
    const core = text.trim();
    if (core === "") return core;
    const exact = this.names[core];
    if (exact !== undefined) {
      this.mark("names", core);
      return exact;
    }
    const pat = toPattern(core);
    const patEs = pat.nums.length > 0 ? this.names[pat.key] : undefined;
    if (patEs !== undefined) {
      this.mark("names", pat.key);
      return patEs.replace(
        /#(\d)/g,
        (m, d: string) => pat.nums[Number(d) - 1] ?? m,
      );
    }
    const tpl = this.template(core, objectives);
    if (tpl !== null) return tpl;
    if (!split) return this.name(core, objectives);
    const lines = core.split("\n");
    if (lines.length > 1) {
      const out = lines.map((l) => this.resolve(l, objectives, true));
      return out.every((l) => l !== null) ? out.join("\n") : null;
    }
    const sentences = core.split(/(?<=[.!?»])\s+(?=[\p{Lu}«])/u);
    if (sentences.length > 1) {
      const out = sentences.map((s) => this.resolve(s, objectives, true));
      return out.every((s) => s !== null) ? out.join(" ") : null;
    }
    return this.name(core, objectives);
  }

  /** Traducción de un texto del logro; si no se sabe, lo apunta en `missing` y devuelve `null`. */
  translate(
    section: string,
    text: string,
    objectives: readonly CatalogObjective[],
  ): string | null {
    const es = this.resolve(text, objectives, true);
    if (es === null) {
      // Por líneas y frases: se apunta solo lo que falta.
      const parts = text
        .trim()
        .split("\n")
        .flatMap((l) => l.split(/(?<=[.!?»])\s+(?=[\p{Lu}«])/u));
      const pending = parts.filter(
        (p) => this.resolve(p, objectives, false) === null,
      );
      for (const p of pending.length > 0 ? pending : [text.trim()]) {
        this.miss(section, p.trim());
      }
    }
    return es;
  }

  /** Diccionario de todo el catálogo. */
  build(): AchievementTexts {
    const categories: Record<string, string> = {};
    const texts: Record<string, string> = {};
    const put = (fr: string, es: string | null): void => {
      if (es !== null) texts[fr.trim()] = es;
    };
    for (const e of this.entries) {
      const c = this.category(e.category);
      if (c !== null) categories[e.category.trim()] = c;
      const name = this.translate("names", e.name, e.objectives);
      put(e.name, name);
      const frCat = e.category.trim();
      if (c !== null && !this.terms.has(frCat)) this.terms.set(frCat, c);
      const frName = e.name.trim();
      if (name !== null && !this.terms.has(frName)) {
        this.terms.set(frName, name);
      }
      put(
        e.description,
        this.translate("descriptions", e.description, e.objectives),
      );
      for (const o of e.objectives) {
        put(o.label, this.translate("objectives", o.label, [o]));
      }
    }
    for (const [fr, es] of Object.entries(this.search)) this.terms.set(fr, es);
    const terms = Object.fromEntries(
      [...this.terms].filter(([fr, es]) => fr !== es),
    );
    return { categories, texts, terms };
  }
}

export function readCatalog(file: string): CatalogEntry[] {
  const data = rec(JSON.parse(fs.readFileSync(file, "utf8")));
  const entries = Array.isArray(data.entries) ? data.entries : [];
  return entries.map((raw) => {
    const e = rec(raw);
    const objectives = Array.isArray(e.objectives) ? e.objectives : [];
    return {
      id: Number(e.id),
      name: String(e.name ?? ""),
      description: String(e.description ?? ""),
      category: String(e.category ?? ""),
      objectives: objectives.map((o) => {
        const r = rec(o);
        return {
          type: String(r.type ?? ""),
          target: Number(r.target ?? 0),
          count: Number(r.count ?? 0),
          label: String(r.label ?? ""),
        };
      }),
    };
  });
}

/** Catálogo de logros de Demonis (`DC_ACHIEVEMENTS_CATALOG` lo cambia). */
export function defaultCatalogFile(): string {
  return path.resolve(
    ROOT,
    process.env.DC_ACHIEVEMENTS_CATALOG ??
      "../Demonis/02-game/achievements/catalog.json",
  );
}

export interface AchievementTextsResult {
  code: number;
  texts: number;
  errors: string[];
}

/**
 * Etapa `demonis-achievements-texts` (sprint 63, T8): escribe `OUT/demonis/achievements/texts.es.json`
 * con la traducción de las categorías y de todos los textos del catálogo. Lo que falta se escribe en
 * `OUT/_build/i18n-missing/demonis-achievements.json` (español a `null`) y la etapa falla.
 */
export async function stageDemonisAchievementTexts(
  paths: PipelinePaths,
  catalogFile: string = defaultCatalogFile(),
): Promise<AchievementTextsResult> {
  const errors: string[] = [];
  const missingFile = path.join(
    paths.build,
    "i18n-missing",
    `${ACHIEVEMENTS_TABLE}.json`,
  );
  if (!fs.existsSync(catalogFile)) {
    errors.push(`falta ${catalogFile}`);
    console.error(`demonis-achievements-texts: falta ${catalogFile}`);
    return { code: 1, texts: 0, errors };
  }
  const localizer = new AchievementLocalizer(
    readCatalog(catalogFile),
    readLangNames(path.join(paths.out, "lang")),
  );
  const out = localizer.build();
  const outFile = path.join(
    paths.out,
    "demonis",
    "achievements",
    "texts.es.json",
  );
  ensureDir(path.dirname(outFile));
  fs.writeFileSync(outFile, stableStringify(out));
  if (localizer.missingCount > 0) {
    ensureDir(path.dirname(missingFile));
    const pending: Record<string, Record<string, null>> = {};
    for (const [section, texts] of localizer.missing) {
      pending[section] = Object.fromEntries([...texts].map((t) => [t, null]));
    }
    fs.writeFileSync(missingFile, stableStringifyPretty(pending));
    errors.push(
      `${localizer.missingCount} textos sin traducción en i18n/${ACHIEVEMENTS_TABLE}.es.json (ver _build/i18n-missing/${ACHIEVEMENTS_TABLE}.json)`,
    );
  } else {
    fs.rmSync(missingFile, { force: true });
  }
  const texts = Object.keys(out.texts).length;
  console.log(
    `demonis-achievements-texts: ${texts} textos, ${Object.keys(out.categories).length} categorías, ${errors.length} errores`,
  );
  for (const e of errors) console.error(`  error ${e}`);
  return { code: errors.length > 0 ? 1 : 0, texts, errors };
}

/**
 * Resolución de hechizos (sprint 28, T4): `lang.spells` y, si el id no está ahí, el catálogo de
 * hechizos modernos (`assets-out/demonis/modern/spells.json`, etapa `demonis-modern-spells`, sacado
 * de `loader.swf`). Los 154 hechizos de las clases 21 a 27 no están en `lang.spells`: toda búsqueda
 * de nombre, icono, descripción o grado de un hechizo pasa por aquí.
 *
 * game-core no lee ficheros: quien carga el lang (el renderer) carga también el catálogo y lo
 * cuelga del lang con `withModernSpells`; los selectores lo recuperan con `modernCatalogOf`.
 */

import { companionSpellIconPath } from "../frigost/companions";
import { formatEffect } from "../items/effectText";
import type { LangData } from "../lang/types";

type Rec = Readonly<Record<string, unknown>>;

const rec = (value: unknown): Rec | null =>
  typeof value === "object" && value !== null ? (value as Rec) : null;
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

/** Un rango de `spells.json`: `row` es la fila en el formato de `lang.spells.S[id].l<n>`. */
export interface ModernSpellRank {
  readonly rank: number;
  readonly minLevel: number;
  readonly ap: number;
  readonly rangeMin: number;
  readonly rangeMax: number;
  readonly effects: readonly string[];
  readonly criticalEffects?: readonly string[];
  readonly row?: readonly unknown[];
}

export interface ModernSpellEntry {
  readonly classId: number;
  readonly order: number;
  readonly name: string;
  readonly description: string;
  /** Ruta relativa a `assets-out/` del icono WebP. */
  readonly icon: string;
  readonly ranks: readonly ModernSpellRank[];
}

export interface ModernSpellClass {
  readonly assetKey: string;
  readonly name?: string;
  /** Texto «Especialidad» del cartel de clase del loader («Masques - boucliers»). */
  readonly role?: string;
  readonly spells: readonly number[];
}

/** `assets-out/demonis/modern/spells.json` (C6, ampliación del sprint 28). */
export interface ModernSpellCatalog {
  readonly schema: 1;
  readonly classes: Readonly<Record<string, ModernSpellClass>>;
  readonly spells: Readonly<Record<string, ModernSpellEntry>>;
}

/** Icono: cuadro del atlas `spellicons/up` (lang) o fichero suelto (catálogo moderno). */
export type SpellIcon =
  | { readonly kind: "atlas"; readonly iconId: number }
  | { readonly kind: "file"; readonly path: string };

export interface SpellLevelInfo {
  readonly level: number;
  /** Nivel del personaje con el que se aprende; `null` si no se sabe. */
  readonly minLevel: number | null;
  readonly ap: number | null;
  readonly rangeMin: number | null;
  readonly rangeMax: number | null;
  readonly effects: readonly string[];
  readonly criticalEffects: readonly string[];
}

export interface SpellInfo {
  readonly id: number;
  readonly name: string;
  readonly description: string;
  readonly icon: SpellIcon | null;
  readonly levels: readonly SpellLevelInfo[];
  /** De dónde sale: `lang.spells`, el catálogo moderno o ninguno («Hechizo <id>»). */
  readonly source: "lang" | "modern" | "gladiatrool" | "unknown";
  /** Clase del catálogo moderno; `null` para los del lang. */
  readonly classId: number | null;
}

/** Clave del lang bajo la que el renderer cuelga el catálogo moderno. */
const MODERN_SPELLS_LANG_KEY = "demonisModernSpells";
/** Clave del lang bajo la que el renderer cuelga los hechizos de Gladiatrool (sprint 29, T5). */
const GLADIA_SPELLS_LANG_KEY = "demonisGladiatroolSpells";

/**
 * `assets-out/demonis/gladiatrool/spells.json` (sprint 29, T5): ids 30000+ en el formato de
 * `lang.spells.S[id]` (`n`, `d`, `i.up`, `l1..l6`), con claves numéricas en la raíz.
 */
export type GladiatroolSpellCatalog = Readonly<Record<string, unknown>>;

/** Valida la forma mínima de `gladiatrool/spells.json`; `null` si no lo es. */
export function parseGladiatroolSpells(
  raw: unknown,
): GladiatroolSpellCatalog | null {
  const r = rec(raw);
  if (r === null) return null;
  for (const [key, entry] of Object.entries(r)) {
    if (!/^\d+$/.test(key) || rec(entry) === null) return null;
  }
  return r;
}

/** El lang con los hechizos de Gladiatrool colgados (o el mismo lang si no hay catálogo). */
export function withGladiatroolSpells(
  lang: LangData,
  catalog: GladiatroolSpellCatalog | null,
): LangData {
  if (catalog === null) return lang;
  return Object.freeze({ ...lang, [GLADIA_SPELLS_LANG_KEY]: catalog });
}

/** Hechizos de Gladiatrool colgados del lang; `null` si no se cargaron. */
export function gladiatroolSpellsOf(
  lang: LangData,
): GladiatroolSpellCatalog | null {
  return parseGladiatroolSpells(lang[GLADIA_SPELLS_LANG_KEY]);
}

/** Valida la forma mínima de `spells.json`; `null` si no lo es. */
export function parseModernSpellCatalog(
  raw: unknown,
): ModernSpellCatalog | null {
  const r = rec(raw);
  if (r === null || r.schema !== 1) return null;
  if (rec(r.classes) === null || rec(r.spells) === null) return null;
  return raw as ModernSpellCatalog;
}

/** El lang con el catálogo moderno colgado (o el mismo lang si no hay catálogo). */
export function withModernSpells(
  lang: LangData,
  catalog: ModernSpellCatalog | null,
): LangData {
  if (catalog === null) return lang;
  return Object.freeze({ ...lang, [MODERN_SPELLS_LANG_KEY]: catalog });
}

/** Catálogo moderno colgado del lang; `null` si no se cargó. */
export function modernCatalogOf(lang: LangData): ModernSpellCatalog | null {
  return parseModernSpellCatalog(lang[MODERN_SPELLS_LANG_KEY]);
}

function langEntry(lang: LangData, id: number): Rec | null {
  return rec(rec(rec(lang.spells)?.S)?.[String(id)]);
}

/** Entrada de `gladiatrool/spells.json` (mismo formato que la del lang). */
function gladiaEntry(lang: LangData, id: number): Rec | null {
  return rec(rec(lang[GLADIA_SPELLS_LANG_KEY])?.[String(id)]);
}

/** Textos de una lista de efectos del lang (`l<n>[0]` o `l<n>[1]`) con `lang.effects.E`. */
function langEffectLines(lang: LangData, list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const effects = rec(rec(lang.effects)?.E);
  const out: string[] = [];
  for (const e of list) {
    if (!Array.isArray(e)) continue;
    const id = num(e[0]);
    const template = id === null ? null : str(rec(effects?.[String(id)])?.d);
    if (template === null) continue;
    const p = (i: number): number | undefined => num(e[i]) ?? undefined;
    const text = formatEffect(template, [p(1), p(2), p(3), undefined]).trim();
    if (text !== "") out.push(text);
  }
  return out;
}

/**
 * Fila de un grado (formato `lang.spells.S[id].l<n>`): del lang o, si el id no está ahí, la `row`
 * del catálogo moderno. `null` si no existe.
 */
export function spellLevelRow(
  id: number,
  level: number,
  lang: LangData,
  modern: ModernSpellCatalog | null = modernCatalogOf(lang),
): readonly unknown[] | null {
  const entry = langEntry(lang, id);
  if (entry !== null) {
    const row = entry[`l${level}`];
    return Array.isArray(row) ? row : null;
  }
  const modernSpell = modern?.spells[String(id)];
  if (modernSpell !== undefined) {
    return modernSpell.ranks.find((r) => r.rank === level)?.row ?? null;
  }
  // Gladiatrool (sprint 29, T5): mismo formato que el lang.
  const row = gladiaEntry(lang, id)?.[`l${level}`];
  return Array.isArray(row) ? row : null;
}

/**
 * Solo el nombre, con el mismo orden que `spellInfo` (lang, catálogo moderno, Gladiatrool) y sin
 * formatear los efectos de los grados (sprint 56: la barra de hechizos lo pide en cada estado).
 * `null` si el id no está en ninguno o su nombre está vacío.
 */
export function spellNameOf(
  id: number,
  lang: LangData,
  modern: ModernSpellCatalog | null,
): string | null {
  const fromLang = langEntry(lang, id);
  const modernSpell = modern?.spells[String(id)];
  const entry =
    fromLang ?? (modernSpell === undefined ? gladiaEntry(lang, id) : null);
  const name =
    entry !== null ? (str(entry.n) ?? `Hechizo ${id}`) : modernSpell?.name;
  return name === undefined || name === "" ? null : name;
}

/**
 * Nombre, icono, descripción y grados de un hechizo: de `lang.spells` o, si no está, del catálogo
 * moderno; un id que no está en ninguno devuelve «Hechizo <id>» sin icono ni grados.
 */
export function spellInfo(
  id: number,
  lang: LangData,
  modern: ModernSpellCatalog | null,
): SpellInfo {
  // Sprint 56: el lang y el catálogo no cambian, así que la ficha se calcula una vez por id (la
  // barra de hechizos la pedía por casilla en cada estado y formateaba los efectos cada vez).
  let byCatalog = SPELL_INFO_CACHE.get(lang);
  if (byCatalog === undefined) {
    byCatalog = new WeakMap();
    SPELL_INFO_CACHE.set(lang, byCatalog);
  }
  const catalogKey = modern ?? NO_CATALOG;
  let byId = byCatalog.get(catalogKey);
  if (byId === undefined) {
    byId = new Map();
    byCatalog.set(catalogKey, byId);
  }
  let info = byId.get(id);
  if (info === undefined) {
    info = Object.freeze(resolveSpellInfo(id, lang, modern));
    byId.set(id, info);
  }
  return info;
}

const NO_CATALOG = {};
const SPELL_INFO_CACHE = new WeakMap<
  LangData,
  WeakMap<object, Map<number, SpellInfo>>
>();

function resolveSpellInfo(
  id: number,
  lang: LangData,
  modern: ModernSpellCatalog | null,
): SpellInfo {
  // Orden: lang, catálogo moderno, Gladiatrool.
  const fromLang = langEntry(lang, id);
  const modernSpell = modern?.spells[String(id)];
  const entry =
    fromLang ?? (modernSpell === undefined ? gladiaEntry(lang, id) : null);
  if (entry !== null) {
    const levels: SpellLevelInfo[] = [];
    for (let level = 1; level <= 6; level++) {
      const row = entry[`l${level}`];
      if (!Array.isArray(row)) continue;
      levels.push({
        level,
        minLevel: num(row[18]),
        ap: num(row[2]),
        rangeMin: num(row[3]),
        rangeMax: num(row[4]),
        effects: langEffectLines(lang, row[0]),
        criticalEffects: langEffectLines(lang, row[1]),
      });
    }
    const up = num(rec(entry.i)?.up);
    // Sprint 29 (T7): los hechizos de compañero no tienen cuadro en `spellicons/up`.
    const companionIcon = up === null ? companionSpellIconPath(id) : null;
    return {
      id,
      name: str(entry.n) ?? `Hechizo ${id}`,
      description: str(entry.d) ?? "",
      icon:
        companionIcon !== null
          ? { kind: "file", path: companionIcon }
          : { kind: "atlas", iconId: up ?? id },
      levels,
      source: fromLang !== null ? "lang" : "gladiatrool",
      classId: null,
    };
  }
  const spell = modernSpell;
  if (spell !== undefined) {
    return {
      id,
      name: spell.name,
      description: spell.description,
      icon: { kind: "file", path: spell.icon },
      levels: spell.ranks.map((r) => ({
        level: r.rank,
        minLevel: r.minLevel,
        ap: r.ap,
        rangeMin: r.rangeMin,
        rangeMax: r.rangeMax,
        effects: r.effects,
        criticalEffects: r.criticalEffects ?? [],
      })),
      source: "modern",
      classId: spell.classId,
    };
  }
  return {
    id,
    name: `Hechizo ${id}`,
    description: "",
    icon: null,
    levels: [],
    source: "unknown",
    classId: null,
  };
}

/** Hechizos de una clase moderna en el orden del grimorio del loader; vacío si no es moderna. */
export function modernClassSpells(
  classId: number,
  modern: ModernSpellCatalog | null,
): readonly number[] {
  return modern?.classes[String(classId)]?.spells ?? [];
}

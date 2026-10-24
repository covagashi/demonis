/**
 * Resolución de hechizos (sprint 28, T4): `lang.spells` y, si el id no está ahí, el catálogo de
 * hechizos modernos (`assets-out/demonis/modern/spells.json`, etapa `demonis-modern-spells`, sacado
 * de `loader.swf`). Los 154 hechizos de las clases 21 a 27 no están en `lang.spells`: toda búsqueda
 * de nombre, icono, descripción o grado de un hechizo pasa por aquí.
 *
 * game-core no lee ficheros: quien carga el lang (el renderer) carga también el catálogo y lo
 * cuelga del lang con `withModernSpells`; los selectores lo recuperan con `modernCatalogOf`.
 */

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
  readonly source: "lang" | "modern" | "unknown";
  /** Clase del catálogo moderno; `null` para los del lang. */
  readonly classId: number | null;
}

/** Clave del lang bajo la que el renderer cuelga el catálogo moderno. */
const MODERN_SPELLS_LANG_KEY = "demonisModernSpells";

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
  const rank = modern?.spells[String(id)]?.ranks.find((r) => r.rank === level);
  return rank?.row ?? null;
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
  const entry = langEntry(lang, id);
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
    return {
      id,
      name: str(entry.n) ?? `Hechizo ${id}`,
      description: str(entry.d) ?? "",
      icon: { kind: "atlas", iconId: up ?? id },
      levels,
      source: "lang",
      classId: null,
    };
  }
  const spell = modern?.spells[String(id)];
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

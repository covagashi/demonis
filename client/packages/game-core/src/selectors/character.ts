/**
 * Selectores de los paneles Características y Hechizos (sprint 21 T7). Puros y sin DOM. Datos de
 * `StatsState` (`As`), `SpellsState` (`SL`) y de los lang `classes`, `spells` y `effects`; reglas de
 * coste en `rules/boostCost.ts` y de subida en `rules/spellUpgrade.ts`.
 */

import type { StatBlock } from "@dc/protocol";

import { modernClassById } from "../data/modernClasses";
import type { LangData } from "../lang/types";
import { type BoostTier, boostTiersOf, tierFor } from "../rules/boostCost";
import { spellGrade } from "../rules/spellCast";
import { canUpgrade, SPELL_MAX_LEVEL } from "../rules/spellUpgrade";
import {
  modernCatalogOf,
  modernClassSpells,
  spellInfo,
  spellLevelRow,
} from "../spells/spellInfo";
import type { SessionState } from "../state/types";
import { selectXpBar } from "./hud";

type Rec = Readonly<Record<string, unknown>>;

function rec(value: unknown): Rec | null {
  return typeof value === "object" && value !== null ? (value as Rec) : null;
}

const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

/** Las seis características que reparten capital, en el orden de la maqueta. */
export const CHARACTERISTIC_STATS = [
  { statId: 10, effectId: 118 },
  { statId: 11, effectId: 125 },
  { statId: 12, effectId: 124 },
  { statId: 13, effectId: 123 },
  { statId: 14, effectId: 119 },
  { statId: 15, effectId: 126 },
] as const;

export interface CharacteristicRow {
  /** Id de `AB` (10 a 15). */
  statId: number;
  /** Id del efecto en `As` (118, 125, ...). */
  effectId: number;
  base: number;
  /** Total menos base: equipo, dones y buffs. */
  bonus: number;
  total: number;
  gifts: number;
  buff: number;
  equipment: number;
  /** Capital que cuesta el siguiente punto; `null` sin tramos en el lang (clases modernas). */
  nextCost: number | null;
  /** Tramos de la clase para la vista previa; `null` si no hay. */
  tiers: readonly BoostTier[] | null;
}

export interface CharacterSheet {
  name: string;
  classId: number;
  className: string;
  level: number;
  /**
   * `progress` sale de `selectXpBar` (sprint 28): en modo `prestige` es el porcentaje del rango
   * y `rank` el rango actual; en modo `level`, `rank` es `null`.
   */
  xp: {
    current: number;
    min: number;
    max: number;
    progress: number;
    mode: "level" | "prestige";
    rank: number | null;
  };
  energy: { current: number; max: number };
  hp: { current: number; max: number };
  ap: number;
  mp: number;
  range: number;
  initiative: number;
  prospecting: number;
  capital: number;
  /** Alineación mostrada (0 = ninguna). */
  alignmentId: number;
  /** Grado, honor y deshonor de la alineación (`As`, sprint 47 H72). */
  alignmentGrade: number;
  honor: number;
  dishonor: number;
  rows: readonly CharacteristicRow[];
  /** Los 42 bloques de `As` por id de efecto. */
  effects: Readonly<Record<number, StatBlock>>;
  /** En pelea no se reparte capital. */
  inFight: boolean;
}

function className(classId: number, lang: LangData): string {
  const modern = modernClassById(classId);
  if (modern !== undefined) return modern.name;
  return str(rec(rec(rec(lang.classes)?.G)?.[String(classId)])?.sn) ?? "";
}

/** Ficha de personaje; `null` mientras no hay personaje o no ha llegado el primer `As`. */
function xpBarFields(state: SessionState): {
  progress: number;
  mode: "level" | "prestige";
  rank: number | null;
} {
  const bar = selectXpBar(state);
  return {
    progress: bar.progress,
    mode: bar.mode,
    rank: bar.mode === "prestige" ? bar.rank : null,
  };
}

export function selectCharacterSheet(
  state: SessionState,
  lang: LangData,
): CharacterSheet | null {
  const character = state.character;
  const stats = state.stats;
  if (character === null || stats === null) return null;
  const rows = CHARACTERISTIC_STATS.map(({ statId, effectId }) => {
    const block = stats.effects[effectId];
    const base = block?.base ?? 0;
    const total = block?.total ?? base;
    const tiers = boostTiersOf(lang, character.classId, statId);
    return {
      statId,
      effectId,
      base,
      bonus: total - base,
      total,
      gifts: block?.gifts ?? 0,
      buff: block?.buff ?? 0,
      equipment: block?.equipment ?? 0,
      nextCost: tiers === null ? null : tierFor(tiers, base)[1],
      tiers,
    };
  });
  return {
    name: character.name,
    classId: character.classId,
    className: className(character.classId, lang),
    level: character.level,
    xp: { ...stats.xp, ...xpBarFields(state) },
    energy: stats.energy,
    hp: stats.hp,
    ap: stats.ap,
    mp: stats.mp,
    range: stats.range,
    initiative: stats.initiative,
    prospecting: stats.prospecting,
    capital: stats.capital,
    alignmentId: stats.alignment.displayedId,
    alignmentGrade: stats.alignment.grade,
    honor: stats.alignment.honor,
    dishonor: stats.alignment.dishonor,
    rows,
    effects: stats.effects,
    inFight: state.fight != null,
  };
}

// ---------------------------------------------------------------------------------------------
// Hechizos

export type SpellUpgradeBlock =
  | "maxLevel"
  | "points"
  | "level"
  | "unknown"
  | "unlearned"
  | "automatic";

export interface SpellRow {
  id: number;
  name: string;
  /** Nivel actual; 0 si el personaje aún no lo tiene. */
  level: number;
  /** Nivel del personaje con el que se aprende (`l1[18]`); `null` si el lang no lo dice. */
  learnLevel: number | null;
  /** Primera posición de la barra (1 a 31); `null` si no está colocado. */
  barPosition: number | null;
  /** Id del icono en el atlas `spellicons/up` (`i.up`). */
  iconId: number;
  /**
   * Icono suelto, ruta relativa a `assets-out/` (hechizos modernos del catálogo del sprint 28);
   * no está si el icono va en el atlas.
   */
  iconPath?: string;
  /** Fondo del icono: los dos primeros colores RGB de `i.bc`; `null` si el lang no los trae. */
  iconColors: readonly [number, number] | null;
  /** PA del nivel actual (o del 1 si aún no lo tiene). */
  ap: number | null;
  upgrade:
    | { ok: true; cost: number; nextLevel: number }
    | { ok: false; reason: SpellUpgradeBlock; need?: number };
  /** Puntos que devuelve bajar un nivel (0 si no se puede bajar). */
  downgradeRefund: number;
}

export interface SpellBook {
  spellPoints: number;
  charLevel: number;
  rows: readonly SpellRow[];
  inFight: boolean;
}

/** Clases 21 a 27: sus hechizos suben solos (`ModernSpellProgressionPolicy`) y no gastan puntos. */
export function isAutomaticSpellClass(classId: number): boolean {
  return modernClassById(classId) !== undefined;
}

function iconColorsOf(bc: unknown): readonly [number, number] | null {
  if (!Array.isArray(bc)) return null;
  const [a, b] = bc as unknown[];
  const first = num(a);
  const second = num(b);
  return first === null || second === null ? null : [first, second];
}

function spellEntry(lang: LangData, spellId: number): Rec | null {
  return rec(rec(rec(lang.spells)?.S)?.[String(spellId)]);
}

/** Libro de hechizos; `null` sin personaje. Los de la clase en su orden y después los ajenos. */
export function selectSpellBook(
  state: SessionState,
  lang: LangData,
): SpellBook | null {
  const character = state.character;
  if (character === null) return null;
  const automaticClass = isAutomaticSpellClass(character.classId);
  const modern = modernCatalogOf(lang);
  const classSpells = rec(
    rec(rec(lang.classes)?.G)?.[String(character.classId)],
  )?.s;
  const order: number[] = [];
  if (Array.isArray(classSpells)) {
    for (const id of classSpells) if (typeof id === "number") order.push(id);
  }
  // Clases 21 a 27: no están en `lang.classes`; su lista sale del catálogo moderno (sprint 28).
  if (order.length === 0)
    order.push(...modernClassSpells(character.classId, modern));
  for (const id of state.spells.byId.keys()) {
    if (!order.includes(id)) order.push(id);
  }
  const spellPoints = state.stats?.spellPoints ?? 0;
  const barPositionOf = new Map<number, number>();
  for (const [position, id] of state.spells.shortcuts) {
    const prev = barPositionOf.get(id);
    if (prev === undefined || position < prev) barPositionOf.set(id, position);
  }
  const rows: SpellRow[] = order.map((id) => {
    const entry = spellEntry(lang, id);
    const level = state.spells.byId.get(id)?.level ?? 0;
    // El servidor decide por hechizo (`ModernSpellProgressionPolicy.canSpendSpellPoints(spellId)`,
    // `client/Player.java:2006`): con doble clase el libro mezcla hechizos que suben solos (los del
    // catálogo moderno) y otros que gastan puntos. Sin catálogo se usa la clase principal.
    const automatic =
      modern === null
        ? automaticClass
        : modern.spells[String(id)] !== undefined;
    const grade = spellGrade(lang, id, Math.max(1, level));
    const learnLevel = spellGrade(lang, id, 1)?.minLevel ?? null;
    let upgrade: SpellRow["upgrade"];
    if (level === 0) upgrade = { ok: false, reason: "unlearned" };
    else if (automatic) upgrade = { ok: false, reason: "automatic" };
    else {
      const check = canUpgrade(
        level,
        spellPoints,
        character.level,
        (l) => spellGrade(lang, id, l)?.minLevel ?? null,
      );
      if (check.ok) {
        upgrade = { ok: true, cost: check.cost, nextLevel: level + 1 };
      } else {
        const need = spellGrade(lang, id, level + 1)?.minLevel;
        upgrade = {
          ok: false,
          reason: check.reason,
          ...(check.reason === "level" && need !== undefined ? { need } : {}),
        };
      }
    }
    const info = spellInfo(id, lang, modern);
    return {
      id,
      name: info.name,
      level,
      learnLevel,
      barPosition: barPositionOf.get(id) ?? null,
      iconId: info.icon?.kind === "atlas" ? info.icon.iconId : id,
      ...(info.icon?.kind === "file" ? { iconPath: info.icon.path } : {}),
      iconColors: iconColorsOf(rec(entry?.i)?.bc),
      ap: grade?.ap ?? null,
      upgrade,
      downgradeRefund: level > 1 && !automatic ? level - 1 : 0,
    };
  });
  return {
    spellPoints,
    charLevel: character.level,
    rows,
    inFight: state.fight != null,
  };
}

export interface SpellDetail {
  id: number;
  level: number;
  description: string;
  ap: number;
  poMin: number;
  poMax: number;
  poModifiable: boolean;
  /** `N` de «1/N»; 0 si no hay. */
  critical: number;
  fail: number;
  perTurn: number;
  lineOnly: boolean;
  needLos: boolean;
  minLevel: number;
  effects: readonly string[];
  criticalEffects: readonly string[];
}

/**
 * Detalle de un nivel (1 a 6) de un hechizo, de `spellInfo` (lang `spells` o catálogo moderno);
 * `null` si no existe.
 */
export function selectSpellDetail(
  lang: LangData,
  spellId: number,
  level: number,
): SpellDetail | null {
  if (level < 1 || level > SPELL_MAX_LEVEL) return null;
  const grade = spellGrade(lang, spellId, level);
  const row = spellLevelRow(spellId, level, lang);
  if (grade === null || row === null) return null;
  const info = spellInfo(spellId, lang, modernCatalogOf(lang));
  const texts = info.levels.find((l) => l.level === level);
  return {
    id: spellId,
    level,
    description: info.description,
    ap: grade.ap,
    poMin: grade.poMin,
    poMax: grade.poMax,
    poModifiable: grade.poModifiable,
    critical: num(row[5]) ?? 0,
    fail: num(row[6]) ?? 0,
    perTurn: grade.perTurn,
    lineOnly: grade.lineOnly,
    needLos: grade.needLos,
    minLevel: grade.minLevel,
    effects: texts?.effects ?? [],
    criticalEffects: texts?.criticalEffects ?? [],
  };
}

/** Primera posición libre de la barra de hechizos (1 a 31); `null` si está llena. */
export function firstFreeSpellPosition(state: SessionState): number | null {
  for (let p = 1; p <= 31; p++) {
    if (!state.spells.shortcuts.has(p)) return p;
  }
  return null;
}

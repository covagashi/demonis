/**
 * Lanzamiento de hechizos (sprint 17 T4, F5). Orden y reglas de `Fight.canCastSpell`
 * (`02-game/src/fight/Fight.java:3405-3649`; alcance :3576-3618, enfriamiento y límites :3618-3649)
 * más las dos reglas del Flash al final (`freeCell`, `walkable`; `SpellsManager.as:211-247`,
 * `GameManager.as:382-407`), firmadas por el usuario el 10-oct-2026. El nivel mínimo no se
 * comprueba (el servidor no lo hace al lanzar). `freeCell` y `walkable` miran `fightMovement` de
 * la celda: en los mapas con terreno moderno de la 1.8.102 manda `terrain.fight` (T3b).
 *
 * Datos del grado en el lang (`spells.S[id].l<nivel>`): 2 PA, 3 PO mín., 4 PO máx., 7 solo en
 * línea, 8 LdV, 9 celda libre, 10 PO modificable, 12 por turno, 13 por objetivo, 14 intervalo,
 * 15 zonas, 16 estados requeridos, 17 estados prohibidos, 18 nivel mínimo.
 */

import type { SpellCastFailure } from "../intents/types";
import type { LangData } from "../lang/types";
import type { SpellCastState } from "../state/fight";
import { HASH } from "./constants";
import { cellToXY, distance } from "./grid";
import { lineOfSight } from "./lineOfSight";
import { fightMovement } from "./mapdata";
import type { PathMap } from "./pathfinding";

export interface SpellZone {
  shape: string;
  size: number;
}

export interface SpellGradeData {
  ap: number;
  poMin: number;
  poMax: number;
  lineOnly: boolean;
  needLos: boolean;
  freeCell: boolean;
  poModifiable: boolean;
  perTurn: number;
  perTarget: number;
  interval: number;
  /** Normales y después críticos, de 2 en 2 (forma y tamaño en base 64). */
  zones: SpellZone[];
  requiredStates: number[];
  forbiddenStates: number[];
  minLevel: number;
}

type Rec = Readonly<Record<string, unknown>>;

function rec(value: unknown): Rec | null {
  return typeof value === "object" && value !== null ? (value as Rec) : null;
}

const num = (v: unknown, fallback = 0): number => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) {
    return Number(v);
  }
  return fallback;
};

const bool = (v: unknown): boolean =>
  v === true || v === 1 || v === "1" || v === "true";

const numList = (v: unknown): number[] =>
  Array.isArray(v)
    ? v.map((x) => num(x, Number.NaN)).filter((x) => !Number.isNaN(x))
    : [];

function parseZones(v: unknown): SpellZone[] {
  if (typeof v !== "string") return [];
  const zones: SpellZone[] = [];
  for (let i = 0; i + 1 < v.length; i += 2) {
    zones.push({
      shape: v.charAt(i),
      size: Math.max(0, HASH.indexOf(v.charAt(i + 1))),
    });
  }
  return zones;
}

/** `lang.spells.S[id]["l" + level]`; `null` si falta. */
export function spellGrade(
  lang: LangData,
  spellId: number,
  level: number,
): SpellGradeData | null {
  const row = rec(rec(rec(lang.spells)?.S)?.[String(spellId)])?.[`l${level}`];
  if (!Array.isArray(row)) return null;
  return {
    ap: num(row[2]),
    poMin: num(row[3]),
    poMax: num(row[4]),
    lineOnly: bool(row[7]),
    needLos: bool(row[8]),
    freeCell: bool(row[9]),
    poModifiable: bool(row[10]),
    perTurn: num(row[12]),
    perTarget: num(row[13]),
    interval: num(row[14]),
    zones: parseZones(row[15]),
    requiredStates: numList(row[16]),
    forbiddenStates: numList(row[17]),
    minLevel: num(row[18]),
  };
}

/** Alcance máximo del servidor (`Fight.java:3595-3618`), incluida la regla de PO negativa. */
export function effectivePoMax(
  poMin: number,
  poMax: number,
  poModifiable: boolean,
  poBonus: number,
): number {
  let max = poMax;
  if (poModifiable) {
    max += poBonus;
    if (max <= poMin) max = poMin + 1;
  }
  return max < poMin ? poMin : max;
}

/** Enfriamiento restante (docs/fight.md sección 6). */
export function spellCooldown(
  casts: SpellCastState | null,
  spellId: number,
  interval: number,
): number {
  if (casts === null) return 0;
  const fixed = casts.cooldowns.get(spellId);
  if (fixed !== undefined) return fixed;
  const last = casts.lastCast.get(spellId);
  if (interval > 0 && last !== undefined) {
    return Math.max(0, interval - (casts.ownTurns - last));
  }
  return 0;
}

export interface SpellCastInput {
  map: PathMap;
  spellId: number;
  /** `null` es `"unknownSpell"`. */
  grade: SpellGradeData | null;
  isMyTurn: boolean;
  casterCell: number;
  cell: number;
  /** PA actuales del luchador jugado. */
  ap: number;
  /** `StatsState.range` (efecto 117). */
  poBonus: number;
  /** `selectOccupiedCells`. */
  occupied: ReadonlySet<number>;
  /** Luchador vivo y visible en `cell`. */
  targetFighterId: number | null;
  /** `FighterState.states` del lanzador. */
  states: ReadonlySet<number>;
  /** `spellCasts` del luchador jugado. */
  casts: SpellCastState | null;
}

export type SpellCastResult =
  | { ok: true }
  | { ok: false; reason: SpellCastFailure };

const fail = (reason: SpellCastFailure): SpellCastResult => ({
  ok: false,
  reason,
});

export function checkSpellCast(input: SpellCastInput): SpellCastResult {
  const { map, grade, spellId, casts } = input;
  if (!input.isMyTurn) return fail("notMyTurn");
  if (grade === null) return fail("unknownSpell");
  if (input.ap < grade.ap) return fail("ap");
  if (
    grade.requiredStates.some((s) => !input.states.has(s)) ||
    grade.forbiddenStates.some((s) => input.states.has(s))
  ) {
    return fail("state");
  }
  const target = map.cells[input.cell];
  if (target === undefined || input.cell < 0 || input.cell >= map.cellCount) {
    return fail("cell");
  }
  if (grade.lineOnly) {
    const a = cellToXY(input.casterCell, map.width);
    const b = cellToXY(input.cell, map.width);
    if (a.x !== b.x && a.y !== b.y) return fail("line");
  }
  if (
    grade.needLos &&
    !lineOfSight(map, input.casterCell, input.cell, input.occupied)
  ) {
    return fail("los");
  }
  const d = distance(input.casterCell, input.cell, map.width);
  const max = effectivePoMax(
    grade.poMin,
    grade.poMax,
    grade.poModifiable,
    input.poBonus,
  );
  if (d < grade.poMin || d > max) return fail("range");
  if (spellCooldown(casts, spellId, grade.interval) > 0) {
    return fail("cooldown");
  }
  if (
    grade.perTurn > 0 &&
    (casts?.perTurn.get(spellId) ?? 0) >= grade.perTurn
  ) {
    return fail("perTurn");
  }
  if (
    grade.perTarget > 0 &&
    input.targetFighterId !== null &&
    (casts?.perTarget.get(`${spellId}:${input.targetFighterId}`) ?? 0) >=
      grade.perTarget
  ) {
    return fail("perTarget");
  }
  if (
    grade.freeCell &&
    (input.targetFighterId !== null ||
      input.occupied.has(input.cell) ||
      fightMovement(target) <= 1)
  ) {
    return fail("freeCell");
  }
  if (!grade.needLos && fightMovement(target) === 0) return fail("walkable");
  return { ok: true };
}

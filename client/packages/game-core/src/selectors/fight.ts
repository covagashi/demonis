/**
 * Selectores de pelea (sprint 17). T1 deja los tres que necesita el HUD del sprint 16; T6 añade
 * `selectIsMyTurn`, `selectOccupiedCells`, `selectEnemyCells`, `selectSpellCooldown`,
 * `selectSpellCast`, `selectReachable` y `selectFightPath` con las firmas de `docs/fight.md`.
 */

import type { LangData } from "../lang/types";
import {
  checkSpellCast,
  findPath,
  reachableCells,
  type SpellCastResult,
  spellCooldown,
  spellGrade,
} from "../rules";
import type { FighterState, FightState, FightTeam } from "../state/fight";
import { selectMapGrid } from "../state/selectors";
import type { SessionState } from "../state/types";

export function selectFight(state: SessionState): FightState | null {
  return state.fight;
}

/**
 * Id de la entidad que juega la sesión: `fight.controlledId` (`AI`/`Aa`) o el personaje. Lo usan
 * acuses, límites de hechizos y «mi turno» (trampa «`AI`/`Aa` cambian quién es yo»).
 */
export function selectPlayedId(state: SessionState): number | null {
  return state.fight?.controlledId ?? state.character?.id ?? null;
}

/** Luchador jugado; `null` fuera de pelea o si aún no llegó su `GM`. */
export function selectPlayedFighter(state: SessionState): FighterState | null {
  const id = selectPlayedId(state);
  if (state.fight === null || id === null) return null;
  return state.fight.fighters.get(id) ?? null;
}

/**
 * Equipo de quien juega la sesión: el del luchador jugado o, si aún no llegó su `GM`, el de `GP`;
 * `null` fuera de pelea o como espectador. Los colores de equipo se pintan por relación con él
 * (maqueta v10: propio azul y rival rojo; revisión final del sprint 18).
 */
export function selectPlayedTeam(state: SessionState): FightTeam | null {
  const fight = state.fight;
  if (fight === null) return null;
  const played = selectPlayedFighter(state);
  if (played !== null) return played.team;
  return fight.spectator ? null : fight.myTeam;
}

/**
 * Quien lanzó la pelea (sprint 53, H74). El servidor solo hace caso de «Bloquear espectadores» al
 * iniciador de su equipo (`fight/Fight.java:2910-2913`, `init0`/`init1`) y no lo manda en ningún
 * paquete: es el primer jugador de su equipo en el orden de los `GM` de colocación, donde el
 * iniciador va siempre el primero. `false` como espectador o fuera de pelea.
 */
export function selectIsFightInitiator(state: SessionState): boolean {
  const { fight, character } = state;
  if (fight === null || fight.spectator || character === null) return false;
  const me = fight.fighters.get(character.id);
  if (me === undefined) return false;
  for (const f of fight.fighters.values()) {
    if (f.team === me.team && f.kind === "player" && f.summonedBy === null) {
      return f.id === character.id;
    }
  }
  return false;
}

/** Mi turno: pelea activa y `turn.actorId` es la entidad jugada (`AI`/`Aa` incluidos). */
export function selectIsMyTurn(state: SessionState): boolean {
  const { fight } = state;
  if (fight === null || fight.phase !== "active" || fight.turn === null) {
    return false;
  }
  return fight.turn.actorId === selectPlayedId(state);
}

/** Celdas de luchadores vivos y no ocultos (decisión 9). */
export function selectOccupiedCells(state: SessionState): ReadonlySet<number> {
  const cells = new Set<number>();
  for (const f of state.fight?.fighters.values() ?? []) {
    if (!f.dead && !f.hidden) cells.add(f.cell);
  }
  return cells;
}

/** Celdas de enemigos vivos y no ocultos (equipo distinto del jugado). */
export function selectEnemyCells(state: SessionState): ReadonlySet<number> {
  const cells = new Set<number>();
  const mine = selectPlayedFighter(state);
  if (mine === null) return cells;
  for (const f of state.fight?.fighters.values() ?? []) {
    if (!f.dead && !f.hidden && f.team !== mine.team) cells.add(f.cell);
  }
  return cells;
}

function gradeOf(state: SessionState, lang: LangData, spellId: number) {
  const entry = state.spells.byId.get(spellId);
  return entry === undefined ? null : spellGrade(lang, spellId, entry.level);
}

/** Enfriamiento restante del hechizo para la entidad jugada (`docs/fight.md` sección 6). */
export function selectSpellCooldown(
  state: SessionState,
  lang: LangData,
  spellId: number,
): number {
  const id = selectPlayedId(state);
  const casts = id === null ? null : (state.fight?.spellCasts.get(id) ?? null);
  const interval = gradeOf(state, lang, spellId)?.interval ?? 0;
  return spellCooldown(casts, spellId, interval);
}

/** `checkSpellCast` con los datos del estado (nivel de `spells.byId`, PO extra de `stats.range`). */
export function selectSpellCast(
  state: SessionState,
  lang: LangData,
  spellId: number,
  cell: number,
): SpellCastResult {
  const me = selectPlayedFighter(state);
  const grid = selectMapGrid(state);
  if (me === null || grid === null || state.fight === null) {
    return { ok: false, reason: "notMyTurn" };
  }
  let targetFighterId: number | null = null;
  for (const f of state.fight.fighters.values()) {
    if (f.cell === cell && !f.dead && !f.hidden) {
      targetFighterId = f.id;
      break;
    }
  }
  return checkSpellCast({
    map: grid,
    spellId,
    grade: gradeOf(state, lang, spellId),
    isMyTurn: selectIsMyTurn(state),
    casterCell: me.cell,
    cell,
    ap: me.ap ?? 0,
    poBonus: state.stats?.range ?? 0,
    occupied: selectOccupiedCells(state),
    targetFighterId,
    states: me.states,
    casts: state.fight.spellCasts.get(me.id) ?? null,
  });
}

/** Celdas alcanzables con los PM del jugado; vacío si no es mi turno o falta la rejilla. */
export function selectReachable(
  state: SessionState,
): ReadonlyMap<number, number> {
  const me = selectPlayedFighter(state);
  const grid = selectMapGrid(state);
  if (me === null || grid === null || !selectIsMyTurn(state)) return new Map();
  return reachableCells(grid, me.cell, me.mp ?? 0, selectOccupiedCells(state));
}

/**
 * Camino de pelea (4 direcciones, `maxSteps` = PM, ocupadas bloquean salvo la propia). `null` si
 * no hay luchador, rejilla, PM o camino que llegue a `cell`.
 */
export function selectFightPath(
  state: SessionState,
  cell: number,
): number[] | null {
  const me = selectPlayedFighter(state);
  const grid = selectMapGrid(state);
  if (me === null || grid === null) return null;
  const mp = me.mp ?? 0;
  if (mp <= 0) return null;
  const blockers = new Set(selectOccupiedCells(state));
  blockers.delete(me.cell);
  const path = findPath(grid, me.cell, cell, {
    fight: true,
    diagonals: false,
    maxSteps: mp,
    blockers,
  });
  if (path === null || path.length === 0) return path;
  return path[path.length - 1] === cell ? path : null;
}

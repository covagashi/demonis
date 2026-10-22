/**
 * Selectores de pelea (sprint 17). T1 deja los tres que necesita el HUD del sprint 16; T6 añade
 * `selectIsMyTurn`, `selectOccupiedCells`, `selectEnemyCells`, `selectSpellCooldown`,
 * `selectSpellCast`, `selectReachable` y `selectFightPath` con las firmas de `docs/fight.md`.
 */

import type { FighterState, FightState } from "../state/fight";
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

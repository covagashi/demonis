/** Selectores del movimiento propio (sprint 14). */

import { logicalCellAt } from "../rules";
import type { SessionState } from "../state/types";

/**
 * Celda lógica del personaje propio en `now`: la del último paso empezado (`data.cellNum` del
 * Flash). Sin movimiento, `actor.cell`. `null` si el actor aún no existe.
 */
export function selectOwnLogicalCell(
  state: SessionState,
  now: number,
): number | null {
  const id = state.character?.id;
  const actor = id === undefined ? undefined : state.actors.get(id);
  if (actor === undefined) return null;
  const m = actor.movement;
  return m === null
    ? actor.cell
    : logicalCellAt(m.cells, m.timeline, now - m.startedAt);
}

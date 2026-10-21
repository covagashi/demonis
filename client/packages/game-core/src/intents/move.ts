/**
 * Intenciones de movimiento e interacción con el mapa (sprint 14). T3: `moveTo`; T4 añade
 * `useObject`, `attackGroup` y `showTriggers` en este mismo fichero.
 *
 * `moveTo` reproduce el clic en celda del Flash (`DofusBattlefield.as:1270-1352`,
 * `InteractionsManager.as:29-110`) en este orden: `GKE` si se mueve, `YAC`, camino, retardo
 * mínimo, camino vacío y `GA001`.
 */

import { out } from "@dc/protocol";

import { reduceLocal } from "../movement/local";
import { selectOwnLogicalCell } from "../movement/selectors";
import { CLICK_MIN_DELAY, encodePath, findPath } from "../rules";
import type { Effect } from "../session/autoReplies";
import { selectCanMoveAllDirections, selectMapGrid } from "../state/selectors";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type { IntentOutcome, MoveToIntent } from "./types";

export function moveToIntent(
  state: SessionState,
  intent: MoveToIntent,
  now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (!Number.isSafeInteger(intent.cell) || intent.cell < 0) {
    return refuse(state, "invalid");
  }
  if (state.fight !== null) return refuse(state, "fight");
  if (state.map === null) return refuse(state, "busyMapChange");
  const grid = selectMapGrid(state);
  if (grid === null) return refuse(state, "noMap");
  const ownId = state.character.id;
  if (!state.actors.has(ownId)) return refuse(state, "notFound");
  const { move } = state.pending;
  const effects: Effect[] = [];
  let next = state;

  // 1. Un movimiento propio en curso se corta; uno en transmisión no se puede cancelar.
  if (move.status === "transmitting") return refuse(state, "busy");
  const origin = selectOwnLogicalCell(state, now) as number;
  if (move.status === "moving" && move.gaId !== null) {
    effects.push({ type: "send", line: out.move.cancel(move.gaId, origin) });
    next = reduceLocal(
      next,
      { type: "move.cancelled", gaId: move.gaId, cell: origin },
      now,
    );
  }
  // 2. Cancela el Autopilot.
  effects.push({ type: "send", line: out.demonis.cancelAutopilot() });
  const stopped = (
    reason: "unwalkable" | "noPath" | "tooFast",
  ): IntentOutcome => ({
    result: { ok: false, reason },
    state: next,
    effects,
  });

  // 3. Camino desde la celda lógica: bloqueadores = otros jugadores (no PNJ ni monstruos).
  const target = grid.cells[intent.cell];
  if (target === undefined || target.movement === 0)
    return stopped("unwalkable");
  const diagonals = selectCanMoveAllDirections(state);
  const blockers = new Set<number>();
  for (const a of state.actors.values()) {
    if (a.kind === "player" && a.id !== ownId && a.cell !== intent.cell) {
      blockers.add(a.cell);
    }
  }
  const reaches = (p: number[] | null): p is number[] =>
    p !== null &&
    (p.length === 0 ? origin === intent.cell : p[p.length - 1] === intent.cell);
  let path = findPath(grid, origin, intent.cell, {
    fight: false,
    diagonals,
    blockers,
  });
  if (!reaches(path)) {
    path = findPath(grid, origin, intent.cell, { fight: false, diagonals });
  }
  if (!reaches(path)) return stopped("noPath");

  // 4. Menos de 800 ms desde el último `GA001`: el personaje ya se paró, no se envía.
  const last = move.lastRequestAt;
  if (last !== null && now - last < CLICK_MIN_DELAY) return stopped("tooFast");

  // 5. Ya está en el destino: no se envía, pero el clic cuenta como hecho.
  if (path.length === 0) {
    return { result: { ok: true, moved: false }, state: next, effects };
  }

  // 6. `GA001` con el camino sin la celda de origen.
  effects.push({
    type: "send",
    line: out.move.request(encodePath([origin, ...path], grid.width)),
  });
  next = reduceLocal(next, { type: "move.requested", at: now }, now);
  return { result: { ok: true }, state: next, effects };
}

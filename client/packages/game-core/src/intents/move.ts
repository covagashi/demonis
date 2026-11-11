/**
 * Intenciones de movimiento e interacción con el mapa (sprint 14). T3: `moveTo`; T4: `useObject`,
 * `attackGroup` y `showTriggers`.
 *
 * `moveTo` reproduce el clic en celda del Flash (`DofusBattlefield.as:1270-1352`,
 * `InteractionsManager.as:29-110`) en este orden: `GKE` si se mueve, `YAC`, camino, retardo
 * mínimo, camino vacío y `GA001`.
 */

import { out } from "@dc/protocol";
import { selectTriggerCells } from "../interactive/objectMenu";
import { reduceLocal } from "../movement/local";
import { selectOwnLogicalCell } from "../movement/selectors";
import {
  CLICK_MIN_DELAY,
  distance,
  encodePath,
  findPath,
  SHOW_TRIGGERS_MIN_DELAY,
} from "../rules";
import type { Effect } from "../session/autoReplies";
import { noteSkillSent } from "../state/house";
import { stopAutopilot } from "../state/navigation";
import { selectCanMoveAllDirections, selectMapGrid } from "../state/selectors";
import type { SessionState } from "../state/types";
import { tutorialEvent } from "../tutorial/engine";
import { refuse } from "./login";
import type {
  AttackGroupIntent,
  IntentOutcome,
  MoveToIntent,
  ShowTriggersIntent,
  UseObjectIntent,
} from "./types";

export function moveToIntent(
  state: SessionState,
  intent: MoveToIntent,
  now: number,
  opts: { stopWhenAdjacent?: boolean } = {},
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (!Number.isSafeInteger(intent.cell) || intent.cell < 0) {
    return refuse(state, "invalid");
  }
  if (state.fight !== null) return refuse(state, "fight");
  // Sprint 52 (H17): durante un minijuego el clic manda `YAC` y lo atiende el guion, no se anda
  // (`DofusBattlefield.as:1270-1288`).
  if (state.world.tutorial?.phase === "running") {
    const o = tutorialEvent(
      state,
      { code: "CELL_RELEASE", cell: intent.cell },
      now,
    );
    return {
      result: { ok: true, moved: false },
      state: o.state,
      effects: [
        { type: "send", line: out.demonis.cancelAutopilot() },
        ...o.effects,
      ],
    };
  }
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
  // Sprint 29: el `YAC` y el `GA001` propios paran el Autopilot (`GameClient.java:6512-6517`).
  next = stopAutopilot(next);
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

  // 3b. Objeto usable al lado (casilla a distancia 1): no hay que andar, el servidor acepta
  // `GA500` desde una celda contigua (T4 `useObject: adjacent object sends only YAC and GA500`).
  if (
    opts.stopWhenAdjacent === true &&
    distance(origin, intent.cell, grid.width) === 1
  ) {
    return { result: { ok: true, moved: false }, state: next, effects };
  }

  // 4. Menos de 800 ms desde el último `GA001`: el personaje ya se paró, no se envía.
  const last = move.lastRequestAt;
  if (
    intent.allowFast !== true &&
    last !== null &&
    now - last < CLICK_MIN_DELAY
  ) {
    return stopped("tooFast");
  }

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

/** Añade `line` al final de un resultado de `moveTo` que cuenta como clic hecho. */
function thenSend(outcome: IntentOutcome, line: string): IntentOutcome {
  if (!outcome.result.ok) return outcome;
  return { ...outcome, effects: [...outcome.effects, { type: "send", line }] };
}

/**
 * Elegir una skill (`useRessource`, `DofusBattlefield.as:2368-2611`): clic en la celda del objeto
 * y, si cuenta como hecho, `GA500<celda>;<skill>`. Orden: `[GKE], YAC, [GA001], GA500`.
 */
export function useObjectIntent(
  state: SessionState,
  intent: UseObjectIntent,
  now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (
    !Number.isSafeInteger(intent.skillId) ||
    intent.skillId < 0 ||
    !Number.isSafeInteger(intent.cell) ||
    intent.cell < 0
  ) {
    return refuse(state, "invalid");
  }
  if (state.pending.move.status === "transmitting") {
    return refuse(state, "busy");
  }
  const sent = thenSend(
    moveToIntent(state, { type: "moveTo", cell: intent.cell }, now, {
      stopWhenAdjacent: true,
    }),
    out.move.useObject(intent.cell, intent.skillId),
  );
  // Sprint 24 T5: el `KCK` que sigue a una skill de casa o cofre decide su `target` con esta skill.
  return sent.result.ok
    ? { ...sent, state: noteSkillSent(sent.state, intent.skillId) }
    : sent;
}

/**
 * Ataque a un grupo de monstruos (Demonis, `DofusBattlefield.as:1527-1535, 1803-1830`): clic en
 * la celda del grupo y después `YAM|<id>` (`GameClient.java:418-440`: si `YAM` llega antes que
 * `GA001` el servidor lo descarta). Orden: `[GKE], YAC, [GA001], YAM`.
 */
export function attackGroupIntent(
  state: SessionState,
  intent: AttackGroupIntent,
  now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  const group = state.actors.get(intent.groupId);
  if (group === undefined) return refuse(state, "notFound");
  if (group.kind !== "monsterGroup") return refuse(state, "invalid");
  return thenSend(
    moveToIntent(state, { type: "moveTo", cell: group.cell }, now),
    out.demonis.attackGroup(intent.groupId),
  );
}

/**
 * `SHOWTRIGGERS` (`KeyManager.as:581-595`, `MapHandler.as:1095-1109`): devuelve las celdas de
 * salida; como mucho una vez cada 800 ms y nunca en pelea. No envía nada.
 */
export function showTriggersIntent(
  state: SessionState,
  _intent: ShowTriggersIntent,
  now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (state.fight !== null) return refuse(state, "fight");
  if (selectMapGrid(state) === null) return refuse(state, "noMap");
  const last = state.pending.lastTriggersAt;
  if (
    last !== undefined &&
    last !== null &&
    now - last < SHOW_TRIGGERS_MIN_DELAY
  ) {
    return refuse(state, "tooFast");
  }
  return {
    result: { ok: true, cells: selectTriggerCells(state) },
    state: { ...state, pending: { ...state.pending, lastTriggersAt: now } },
    effects: [],
  };
}

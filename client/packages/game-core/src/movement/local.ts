/**
 * Eventos locales de la sesión (sprint 14, T3; C4): lo que el cliente hace y el servidor no
 * cuenta (enviar `GA001`, enviar `GKK`/`GKE`, agotar los 5 s de `transmitting`). Los emite el
 * runtime (intenciones y planificador) y los aplica `reduceLocal`, puro. Reglas:
 * `sprints/sprint-14-movimiento-interaccion.md`, T3 paso 3.
 */

import type { Actor, ActorMovement } from "../actors/types";
import { reduceHdvRetryDue, reduceHdvSent } from "../reducers/hdv";
import { reduceZaapTimeout } from "../reducers/zaap";
import type { HdvReadClass } from "../state/hdv";
import { reduceAutopilotIdle } from "../state/navigation";
import type { OwnMoveState, SessionState } from "../state/types";

export type LocalEvent =
  | { type: "move.requested"; at: number }
  | { type: "move.cancelled"; gaId: number; cell: number }
  | { type: "ack.sent"; gaId: number }
  | { type: "move.timeout" }
  // Sprint 17 (pelea, `docs/fight.md` sección 7): lo que el programador envía o da por cerrado.
  | { type: "fight.passSent" }
  | { type: "fight.castTimeout"; openedAt: number }
  | { type: "fight.gameCreateSent" }
  // Sprint 24 (zaap): el `WU`/`Wu` enviado en `at` no tuvo respuesta.
  | { type: "zaap.timeout"; at: number }
  // Sprint 25 (mercadillo): vence el plazo de un reintento tras `busy` o de una petición
  // diferida (`dueAt`), y el planificador avisa de que ya envió la de `reqId`.
  | { type: "hdv.retryDue"; cls: HdvReadClass; dueAt: number }
  | { type: "hdv.sent"; cls: HdvReadClass; reqId: number }
  // Sprint 29 (Autopilot): 15 s sin `GA` propio del servidor desde `since`.
  | { type: "autopilot.idle"; since: number };

function withFightPending(
  state: SessionState,
  patch: Partial<SessionState["pending"]["fight"]>,
): SessionState {
  return {
    ...state,
    pending: { ...state.pending, fight: { ...state.pending.fight, ...patch } },
  };
}

function withMove(state: SessionState, patch: Partial<OwnMoveState>) {
  return {
    ...state,
    pending: { ...state.pending, move: { ...state.pending.move, ...patch } },
  };
}

/** Recorta un movimiento en `cell` (se queda hasta el final del paso que llega a esa celda). */
function truncate(movement: ActorMovement, cell: number): ActorMovement | null {
  const at = movement.cells.indexOf(cell);
  if (at === -1) return null;
  const steps = movement.timeline.steps.slice(0, at);
  const last = steps[steps.length - 1];
  return {
    ...movement,
    cells: movement.cells.slice(0, at + 1),
    timeline: { steps, totalMs: last === undefined ? 0 : last.endMs },
  };
}

export function reduceLocal(
  state: SessionState,
  ev: LocalEvent,
  now: number,
): SessionState {
  const { move } = state.pending;
  switch (ev.type) {
    case "move.requested":
      return withMove(state, {
        status: "transmitting",
        transmittedAt: ev.at,
        lastRequestAt: ev.at,
      });
    case "move.cancelled": {
      const ownId = state.character?.id;
      const actor = ownId === undefined ? undefined : state.actors.get(ownId);
      let actors = state.actors;
      if (actor?.movement != null) {
        const cut = truncate(actor.movement, ev.cell);
        if (cut !== null) {
          const lastStep = cut.timeline.steps[cut.timeline.steps.length - 1];
          const next: Actor = {
            ...actor,
            cell: ev.cell,
            dir: lastStep?.dir ?? actor.dir,
            movement: cut,
          };
          actors = new Map(state.actors).set(actor.id, next);
        }
      }
      return {
        ...state,
        actors,
        pending: {
          ...state.pending,
          acks: state.pending.acks.filter((a) => a.gaId !== ev.gaId),
          awaitingBn: state.pending.awaitingBn + 1,
          move: { ...move, status: "idle", gaId: null, lastResult: "ok" },
        },
      };
    }
    case "ack.sent": {
      const own = move.status === "moving" && move.gaId === ev.gaId;
      // Solo el `GKK` de un movimiento recibe `BN`; el de una acción (500/501) no
      // (GameClient.java:7368-7493, `GAME_SEND_BN` solo en el caso 1).
      const kind = state.pending.acks.find((a) => a.gaId === ev.gaId)?.kind;
      return {
        ...state,
        pending: {
          ...state.pending,
          acks: state.pending.acks.filter((a) => a.gaId !== ev.gaId),
          awaitingBn: state.pending.awaitingBn + (kind === "move" ? 1 : 0),
          move: own
            ? { ...move, status: "idle", gaId: null, lastResult: "ok" }
            : move,
        },
      };
    }
    case "move.timeout":
      if (move.status !== "transmitting") return state;
      return withMove(state, { status: "idle", lastResult: "timeout" });
    case "fight.passSent":
      return withFightPending(state, { passQueued: false });
    case "fight.castTimeout":
      // Solo cierra el lanzamiento que abrió ese temporizador, no uno posterior.
      return state.pending.fight.castOpenSince === ev.openedAt
        ? withFightPending(state, { castOpenSince: null })
        : state;
    case "fight.gameCreateSent":
      return withFightPending(state, { gameCreateDue: false });
    case "zaap.timeout":
      return reduceZaapTimeout(state, ev.at);
    case "hdv.retryDue":
      return reduceHdvRetryDue(state, ev.cls, ev.dueAt, now);
    case "hdv.sent":
      return reduceHdvSent(state, ev.cls, ev.reqId);
    case "autopilot.idle":
      return reduceAutopilotIdle(state, ev.since);
  }
}

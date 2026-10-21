/**
 * Reducer de `GA` (`move.action`) y de `BN` (`basic.noop`) fuera de pelea (sprint 14, T3; en
 * pelea no hace nada: sprint 17). Reglas: `sprints/sprint-14-movimiento-interaccion.md`, T3 paso 1
 * y 2. Los `GKK` que se derivan de aquí (`pending.acks`) los envía `scheduler.ts`.
 */

import type { PacketOf } from "@dc/protocol";
import { NO_ACTORS } from "../actors/reducer";
import type { Actor, ActorMovement } from "../actors/types";
import {
  decodePath,
  directionBetween,
  expandPath,
  movementTimeline,
  type Point,
  positionAt,
  selectMoveMode,
} from "../rules";
import { selectMapGrid } from "../state/selectors";
import type { PendingAck, SessionState } from "../state/types";

/** Cuánto espera `transmitting` una difusión o un rechazo antes de `move.timeout` (ms). */
export const MOVE_TRANSMIT_TIMEOUT_MS = 5000;

function isMounted(actor: Actor): boolean {
  const wire = actor.wire;
  return "mount" in wire && wire.mount !== null;
}

function setActor(state: SessionState, actor: Actor): SessionState {
  return { ...state, actors: new Map(state.actors).set(actor.id, actor) };
}

function addAck(state: SessionState, ack: PendingAck): SessionState {
  return {
    ...state,
    pending: { ...state.pending, acks: [...state.pending.acks, ack] },
  };
}

function reduceMove(
  state: SessionState,
  packet: PacketOf<"move.action">,
  now: number,
): SessionState {
  const { gaId, actorId } = packet;
  if (actorId === null) return state;
  const ownId = state.character?.id;
  const isOwn = actorId === ownId;
  const actor = state.actors.get(actorId);
  if (actor === undefined && !isOwn) return state;
  const grid = selectMapGrid(state);
  const steps = decodePath(packet.params);
  const expanded =
    grid === null ? null : expandPath(steps, grid.width, grid.cellCount);
  // Camino inválido o sin rejilla: movimiento nulo en la celda de origen (el servidor lo difunde
  // así, `GameClient.java:6727-6733`) o en la última celda leída.
  const cells: number[] =
    expanded !== null && expanded.length > 0
      ? expanded
      : [steps[steps.length - 1]?.cell ?? actor?.cell ?? 0];

  let totalMs = 0;
  let next = state;
  if (actor !== undefined) {
    const prev = actor.movement;
    // El movimiento anterior sin terminar (multiclic) cede su posición interpolada. Sin pasos
    // `positionAt` da `{0,0}`: no es un punto válido, se parte del centro de la celda.
    const from: Point | undefined =
      prev !== null && prev.timeline.steps.length > 0
        ? positionAt(prev.timeline, now - prev.startedAt)
        : undefined;
    const mode = selectMoveMode(cells.length, actor.kind, state.fight !== null);
    const mounted = isMounted(actor);
    const timeline =
      grid === null
        ? { steps: [], totalMs: 0 }
        : movementTimeline(grid, cells, {
            mode,
            mounted,
            ...(from === undefined ? {} : { from }),
          });
    totalMs = timeline.totalMs;
    const movement: ActorMovement = {
      gaId,
      cells,
      startedAt: now,
      mode,
      mounted,
      timeline,
    };
    const lastStep = timeline.steps[timeline.steps.length - 1];
    next = setActor(next, {
      ...actor,
      cell: cells[cells.length - 1] as number,
      dir: lastStep?.dir ?? actor.dir,
      movement,
      anim: null,
    });
  }
  if (isOwn && gaId !== null) {
    next = addAck(
      {
        ...next,
        pending: {
          ...next.pending,
          move: { ...next.pending.move, status: "moving", gaId },
        },
      },
      { gaId, dueAt: now + Math.ceil(totalMs), kind: "move" },
    );
  }
  return next;
}

/** `GA<gaId>;501;<actor>;<celda>,<duraciónMs>[,<n>]` (`GameCase.java:950-962`). */
function reduceGather(
  state: SessionState,
  packet: PacketOf<"move.action">,
  now: number,
): SessionState {
  const { gaId, actorId } = packet;
  if (actorId === null) return state;
  const [cellText, durationText, nText] = packet.params.split(",");
  const cell = Number(cellText);
  const duration = Number(durationText);
  if (
    cellText === "" ||
    durationText === "" ||
    !Number.isInteger(cell) ||
    !Number.isFinite(duration) ||
    duration < 0
  ) {
    return state;
  }
  const n = nText === undefined || nText === "" ? 0 : Number(nText);
  const grid = selectMapGrid(state);
  let next = state;
  const actor = state.actors.get(actorId);
  if (actor !== undefined) {
    next = setActor(next, {
      ...actor,
      dir:
        grid === null
          ? actor.dir
          : directionBetween(actor.cell, cell, grid.width),
      anim: {
        name: Number.isFinite(n) && n !== 0 ? `anim${n}` : "static",
        loop: true,
        until: now + duration,
      },
    });
  }
  if (actorId === state.character?.id && gaId !== null) {
    next = addAck(next, { gaId, dueAt: now + duration, kind: "action" });
  }
  return next;
}

export function reduceMoveAction(
  state: SessionState,
  packet: PacketOf<"move.action">,
  now: number,
): SessionState {
  if (state.fight !== null) return state;
  switch (packet.type) {
    case 0:
      // Puede ser el rechazo de un esclavo de Héroes (`SocketManager.java:1067-1070`).
      if (state.pending.move.status !== "transmitting") return state;
      return {
        ...state,
        pending: {
          ...state.pending,
          move: {
            ...state.pending.move,
            status: "idle",
            lastResult: "rejected",
          },
        },
      };
    case 1:
      return reduceMove(state, packet, now);
    case 2:
      if (packet.actorId !== state.character?.id) return state;
      return {
        ...state,
        map: null,
        actors: NO_ACTORS,
        pending: {
          ...state.pending,
          acks: [],
          move: { ...state.pending.move, status: "idle", gaId: null },
        },
      };
    case 501:
      return reduceGather(state, packet, now);
    default:
      return state;
  }
}

/**
 * `BN`: acuse normal de un `GKK`/`GKE` ya enviado (se descuenta) o, sin acuse pendiente mientras
 * se transmite, rechazo por muerte o `walkFast` (`GameClient.java:6643-6693`).
 */
export function reduceNoop(state: SessionState): SessionState {
  const { awaitingBn, move } = state.pending;
  if (awaitingBn > 0) {
    return {
      ...state,
      pending: { ...state.pending, awaitingBn: awaitingBn - 1 },
    };
  }
  if (move.status !== "transmitting") return state;
  return {
    ...state,
    pending: {
      ...state.pending,
      move: { ...move, status: "idle", lastResult: "refused" },
    },
  };
}

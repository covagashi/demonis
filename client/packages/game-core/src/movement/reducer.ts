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
  type MoveMode,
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

/**
 * Aplica el `GA<gaId>;1;<actor>;<camino>` a un actor: celda final, dirección y `movement` con su
 * línea de tiempo. Lo comparten el reducer de fuera de pelea y el de pelea (`fight/actions.ts`);
 * el acuse lo añade quien llama. `totalMs` es 0 si no hay actor o rejilla.
 */
export function moveActor(
  state: SessionState,
  actorId: number,
  gaId: number | null,
  params: string,
  now: number,
): { state: SessionState; totalMs: number } {
  const actor = state.actors.get(actorId);
  if (actor === undefined) return { state, totalMs: 0 };
  const grid = selectMapGrid(state);
  const steps = decodePath(params);
  const expanded =
    grid === null ? null : expandPath(steps, grid.width, grid.cellCount);
  // Camino inválido o sin rejilla: movimiento nulo en la celda de origen (el servidor lo difunde
  // así, `GameClient.java:6744-6750`) o en la última celda leída.
  const cells: number[] =
    expanded !== null && expanded.length > 0
      ? expanded
      : [steps[steps.length - 1]?.cell ?? actor.cell];

  return moveActorAlong(state, actorId, gaId, cells, now);
}

/** Como `moveActor`, con las celdas ya expandidas y un modo forzado (`slide` en pelea). */
export function moveActorAlong(
  state: SessionState,
  actorId: number,
  gaId: number | null,
  cells: readonly number[],
  now: number,
  forced?: MoveMode,
): { state: SessionState; totalMs: number } {
  const actor = state.actors.get(actorId);
  if (actor === undefined) return { state, totalMs: 0 };
  const grid = selectMapGrid(state);
  const prev = actor.movement;
  // El movimiento anterior sin terminar (multiclic) cede su posición interpolada. Sin pasos
  // `positionAt` da `{0,0}`: no es un punto válido, se parte del centro de la celda.
  const from: Point | undefined =
    prev !== null && prev.timeline.steps.length > 0
      ? positionAt(prev.timeline, now - prev.startedAt)
      : undefined;
  const mode = selectMoveMode(
    cells.length,
    actor.kind,
    state.fight !== null,
    forced,
  );
  const mounted = isMounted(actor);
  const timeline =
    grid === null
      ? { steps: [], totalMs: 0 }
      : movementTimeline(grid, cells, {
          mode,
          mounted,
          ...(from === undefined ? {} : { from }),
        });
  const movement: ActorMovement = {
    gaId,
    cells,
    startedAt: now,
    mode,
    mounted,
    timeline,
  };
  const lastStep = timeline.steps[timeline.steps.length - 1];
  // Andar termina el gesto (el Flash vuelve a `static`; el servidor no manda `eUK|0`).
  const { emote: _emote, ...still } = actor;
  return {
    state: setActor(state, {
      ...still,
      cell: cells[cells.length - 1] as number,
      dir: lastStep?.dir ?? actor.dir,
      movement,
      anim: null,
    }),
    totalMs: timeline.totalMs,
  };
}

function reduceMove(
  state: SessionState,
  packet: PacketOf<"move.action">,
  now: number,
): SessionState {
  const { gaId, actorId } = packet;
  if (actorId === null) return state;
  const isOwn = actorId === state.character?.id;
  if (!state.actors.has(actorId) && !isOwn) return state;
  const moved = moveActor(state, actorId, gaId, packet.params, now);
  let next = moved.state;
  if (isOwn && gaId !== null) {
    next = addAck(
      {
        ...next,
        pending: {
          ...next.pending,
          move: { ...next.pending.move, status: "moving", gaId },
        },
      },
      { gaId, dueAt: now + Math.ceil(moved.totalMs), kind: "move" },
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

/**
 * `GA;617;<A>;<A>,<B>,<sacerdote>`: el sacerdote pregunta a `A` si se casa con `B`
 * (`common/SocketManager.java:2488-2494`, `game/world/World.java:1886-1900`). Solo abre la pregunta si `A`
 * es el personaje (`GameActionsEx.as:234-246`); el bocadillo del sacerdote llega con su `cMK`.
 */
function reduceMarriageQuestion(
  state: SessionState,
  packet: PacketOf<"move.action">,
): SessionState {
  const [a, b] = packet.params.split(",").map(Number);
  if (
    packet.actorId === null ||
    a === undefined ||
    b === undefined ||
    !Number.isInteger(a) ||
    !Number.isInteger(b) ||
    a !== state.character?.id
  ) {
    return state;
  }
  return {
    ...state,
    world: {
      ...state.world,
      marriage: { refId: packet.actorId, askedId: a, otherId: b },
    },
  };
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
    case 2: {
      if (packet.actorId !== state.character?.id) return state;
      // Con parámetro, la cinemática `<n>.swf` tapa el cambio de mapa (`GameActionsEx.as:179-201`).
      const film = /^\d+$/u.test(packet.params) ? Number(packet.params) : null;
      return {
        ...state,
        map: null,
        actors: NO_ACTORS,
        pending: {
          ...state.pending,
          acks: [],
          move: { ...state.pending.move, status: "idle", gaId: null },
        },
        ...(film === null
          ? {}
          : {
              world: {
                ...state.world,
                cinematic: {
                  id: film,
                  seq: (state.world.cinematic?.seq ?? 0) + 1,
                },
              },
            }),
      };
    }
    case 501:
      return reduceGather(state, packet, now);
    case 617:
      return reduceMarriageQuestion(state, packet);
    default:
      return state;
  }
}

/**
 * `BN`: acuse normal de un `GKK`/`GKE` ya enviado (se descuenta) o, sin acuse pendiente mientras
 * se transmite, rechazo por muerte o `walkFast` (`GameClient.java:6660-6710`).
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

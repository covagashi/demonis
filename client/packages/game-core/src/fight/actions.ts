/**
 * Acciones `GA` en pelea (sprint 17, T5): tabla «Acciones `GA` en pelea» del sprint con las
 * integraciones I1 a I5 y F2 de `docs/fight.md`. `reduceFightAction` parsea y delega en
 * `applyFightAction`, que recibe la acción ya construida.
 */

import type { FightAction, PacketOf, ServerPacket } from "@dc/protocol";
import {
  DEFAULT_PARSE_CONTEXT,
  parseFightAction,
  parseServer,
} from "@dc/protocol";
import { reduceActorList } from "../actors/reducer";
import { moveActor, moveActorAlong } from "../movement/reducer";
import { selectPlayedId } from "../selectors/fight";
import { FIGHT_DIE_ANIM_MS } from "../state/fight";
import type { SessionState } from "../state/types";
import { syncFightersFromActorList } from "./reducer";
import {
  emptyCasts,
  patchActor,
  patchFighter,
  placeFighter,
  pushEvent,
  setCasts,
  withFight,
  withPendingFight,
} from "./util";

export type NestedReduce = (
  state: SessionState,
  packet: ServerPacket,
  now: number,
) => SessionState;

/** `GA;900` a `GA;902` (también fuera de pelea): reto a duelo del personaje. */
export function reduceDuel(
  state: SessionState,
  packet: PacketOf<"move.action">,
): SessionState {
  if (packet.type < 900 || packet.type > 902) return state;
  const own = state.character?.id;
  const other = Number(packet.params);
  if (own === undefined || packet.actorId === null) return state;
  if (packet.params === "" || !Number.isInteger(other)) return state;
  if (packet.actorId !== own && other !== own) return state;
  if (packet.type === 900) {
    return { ...state, duel: { from: packet.actorId, to: other } };
  }
  return state.duel === null ? state : { ...state, duel: null };
}

export function reduceFightAction(
  state: SessionState,
  packet: PacketOf<"move.action">,
  now: number,
  nested: NestedReduce,
): SessionState {
  if (state.fight === null) return state;
  const action = parseFightAction(packet.type, packet.params);
  return applyFightAction(
    reduceDuel(state, packet),
    packet,
    action,
    now,
    nested,
  );
}

/** Suma `delta` a una cifra; `null` sigue `null` y `hp` se acota. */
function addDelta(
  value: number | null,
  delta: number,
  max?: number | null,
): number | null {
  if (value === null) return null;
  const sum = value + delta;
  if (max === undefined) return sum;
  return Math.min(max ?? Number.POSITIVE_INFINITY, Math.max(0, sum));
}

function applyMove(
  state: SessionState,
  packet: PacketOf<"move.action">,
  path: string,
  now: number,
): SessionState {
  const { actorId, gaId } = packet;
  if (actorId === null) return state;
  const moved = moveActor(state, actorId, gaId, path, now);
  const actor = moved.state.actors.get(actorId);
  let next = moved.state;
  if (actor !== undefined) {
    next = patchFighter(next, actorId, { cell: actor.cell, dir: actor.dir });
    // El servidor mueve al llevado con el porteador sin `GA` (`Fight.java:3807-3812`) y rompe
    // el vínculo si se mueve el llevado (`Fight.java:3762-3774`).
    const self = next.fight?.fighters.get(actorId);
    if (self?.carriedBy != null) {
      next = patchFighter(next, actorId, { carriedBy: null });
    }
    for (const f of next.fight?.fighters.values() ?? []) {
      if (f.carriedBy === actorId) next = placeFighter(next, f.id, actor.cell);
    }
  }
  // F2: solo el movimiento del jugado, una vez por `gaId`.
  if (
    gaId !== null &&
    actorId === selectPlayedId(next) &&
    !next.pending.acks.some((a) => a.gaId === gaId)
  ) {
    next = {
      ...next,
      pending: {
        ...next.pending,
        move: { ...next.pending.move, status: "moving", gaId },
        acks: [
          ...next.pending.acks,
          { gaId, dueAt: now + Math.ceil(moved.totalMs), kind: "fightMove" },
        ],
      },
    };
  }
  return next;
}

/** `GA;5`: una celda en modo `slide`. */
function applySlide(
  state: SessionState,
  targetId: number,
  cell: number,
  now: number,
): SessionState {
  const actor = state.actors.get(targetId);
  if (actor === undefined) return placeFighter(state, targetId, cell);
  const moved = moveActorAlong(
    state,
    targetId,
    null,
    [actor.cell, cell],
    now,
    "slide",
  );
  return patchFighter(moved.state, targetId, { cell });
}

function applyDeath(
  state: SessionState,
  targetId: number,
  now: number,
): SessionState {
  let next = withFight(state, (fight) => {
    const fighters = new Map(fight.fighters);
    for (const [id, f] of fighters) {
      if (id === targetId) fighters.set(id, { ...f, dead: true });
      else if (f.carriedBy === targetId)
        fighters.set(id, { ...f, carriedBy: null });
    }
    return { ...fight, fighters };
  });
  next = patchActor(next, targetId, {
    anim: { name: "die", loop: false, until: now + FIGHT_DIE_ANIM_MS },
  });
  return next;
}

function applySummon(
  state: SessionState,
  entry: Extract<FightAction, { t: "summon" }>["entry"],
  actorId: number | null,
): SessionState {
  const list: PacketOf<"actor.list"> = { kind: "actor.list", entries: [entry] };
  const next = syncFightersFromActorList(reduceActorList(state, list), list);
  // La resurrección (`Effect.java:2509-2513`) trae como actor al propio resucitado.
  if (entry.op === "remove" || actorId === null || actorId === entry.actor.id) {
    return next;
  }
  return patchFighter(next, entry.actor.id, { summonedBy: actorId });
}

function applySpell(
  state: SessionState,
  actorId: number | null,
  action: Extract<FightAction, { t: "spell" }>,
  now: number,
): SessionState {
  if (actorId === null || actorId !== selectPlayedId(state)) return state;
  const next = withFight(state, (fight) => {
    const casts = fight.spellCasts.get(actorId) ?? emptyCasts();
    const perTurn = new Map(casts.perTurn);
    perTurn.set(action.spellId, (perTurn.get(action.spellId) ?? 0) + 1);
    const perTarget = new Map(casts.perTarget);
    for (const f of fight.fighters.values()) {
      if (f.cell === action.cell && !f.dead) {
        const key = `${action.spellId}:${f.id}`;
        perTarget.set(key, (perTarget.get(key) ?? 0) + 1);
        break;
      }
    }
    const lastCast = new Map(casts.lastCast).set(
      action.spellId,
      casts.ownTurns,
    );
    const cooldowns = new Map(casts.cooldowns);
    cooldowns.delete(action.spellId);
    return setCasts(fight, actorId, {
      ...casts,
      perTurn,
      perTarget,
      lastCast,
      cooldowns,
    });
  });
  return withPendingFight(next, { castOpenSince: now });
}

function applyObjectFrame(
  state: SessionState,
  cell: number,
  frame: number,
): SessionState {
  const map = state.map;
  if (map === null) return state;
  return {
    ...state,
    map: { ...map, objectFrames: new Map(map.objectFrames).set(cell, frame) },
  };
}

/**
 * Efecto de una acción `GA` de pelea sobre `fighters`, `actors` y `pending`; después añade el
 * `FightEvent`. Sin pelea no hace nada.
 */
export function applyFightAction(
  state: SessionState,
  packet: PacketOf<"move.action">,
  action: FightAction,
  now: number,
  nested: NestedReduce,
): SessionState {
  if (state.fight === null) return state;
  const actorId = packet.actorId;
  let next = state;
  switch (action.t) {
    case "move":
      next = applyMove(state, packet, action.path, now);
      break;
    case "lp":
      next = patchFighter(state, action.targetId, (f) => ({
        hp: addDelta(f.hp, action.delta, f.hpMax),
      }));
      break;
    case "ap":
      next = patchFighter(state, action.targetId, (f) => ({
        ap: addDelta(f.ap, action.delta),
      }));
      // `GA;102;<jugado>;<jugado>,-0`: cierre del lanzamiento (`Fight.java:3346-3351`).
      if (
        action.type === 102 &&
        action.delta === 0 &&
        actorId === action.targetId &&
        actorId === selectPlayedId(state)
      ) {
        next = withPendingFight(next, { castOpenSince: null });
      }
      break;
    case "mp":
      next = patchFighter(state, action.targetId, (f) => ({
        mp: addDelta(f.mp, action.delta),
      }));
      break;
    case "die":
      next = applyDeath(state, action.targetId, now);
      break;
    case "teleport":
      next = placeFighter(state, action.targetId, action.cell);
      break;
    case "slide":
      next = applySlide(state, action.targetId, action.cell, now);
      break;
    case "direction":
      next = patchActor(
        patchFighter(state, action.targetId, { dir: action.dir }),
        action.targetId,
        {
          dir: action.dir,
        },
      );
      break;
    case "carry": {
      const carrier =
        actorId === null ? undefined : state.fight.fighters.get(actorId);
      if (actorId !== null && carrier !== undefined) {
        next = placeFighter(
          patchFighter(state, action.carriedId, { carriedBy: actorId }),
          action.carriedId,
          carrier.cell,
        );
      }
      break;
    }
    case "throw": {
      let thrown: number | null = null;
      for (const f of state.fight.fighters.values()) {
        if (f.carriedBy === actorId) thrown = f.id;
      }
      if (thrown !== null) {
        next = placeFighter(
          patchFighter(state, thrown, { carriedBy: null }),
          thrown,
          action.cell,
        );
      }
      break;
    }
    case "uncarry":
      next = placeFighter(
        patchFighter(state, action.carriedId, { carriedBy: null }),
        action.carriedId,
        action.cell,
      );
      break;
    case "state":
      next = patchFighter(state, action.targetId, (f) => {
        const states = new Set(f.states);
        if (action.on) states.add(action.stateId);
        else states.delete(action.stateId);
        return { states };
      });
      break;
    case "invisible":
      next = patchFighter(state, action.targetId, { hidden: action.turns > 0 });
      break;
    case "summon":
      next = applySummon(state, action.entry, actorId);
      break;
    case "spell":
      next = applySpell(state, actorId, action, now);
      break;
    case "objectFrame":
      next = applyObjectFrame(state, action.cell, action.frame);
      break;
    case "command":
      next = nested(
        state,
        parseServer(action.line, { ...DEFAULT_PARSE_CONTEXT, fighting: true }),
        now,
      );
      break;
    case "tackle":
      // Placaje fallido: el servidor manda `GA;104`, `129` y `102` sin `GA;1` ni `GA;0`
      // (`Fight.java:3693-3708`); el movimiento propio no se queda en `transmitting`.
      if (
        actorId !== null &&
        actorId === selectPlayedId(state) &&
        state.pending.move.status === "transmitting"
      ) {
        next = {
          ...state,
          pending: {
            ...state.pending,
            move: { ...state.pending.move, status: "idle" },
          },
        };
      }
      break;
    case "reject":
      // Como en el sprint 14: solo cuenta mientras se transmite (puede ser de un esclavo).
      if (state.pending.move.status === "transmitting") {
        next = {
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
      }
      break;
    default:
      break;
  }
  // GameActionsEx.as:389-400: el Flash busca el sprite del `GA;950` y sin él no escribe la línea
  // (el game lo manda antes del `GM` al entrar en pelea, `fixtures/golden/fight/pvm.jsonl:10-13`).
  // Se decide aquí, cuando llega, y no al pintar: más tarde el luchador ya tiene nombre.
  if (action.t === "state" && !state.actors.has(action.targetId)) return next;
  return pushEvent(next, actorId, action, now);
}

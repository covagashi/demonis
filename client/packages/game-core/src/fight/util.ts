/**
 * Ayudas comunes de los reducers de pelea (sprint 17, T5): parches de luchador y de actor en el
 * mismo paso (`docs/fight.md` sección 4), eventos y contadores de lanzamiento.
 */

import type {
  FightEvent,
  FighterState,
  FightState,
  SpellCastState,
} from "../state/fight";
import { FIGHT_EVENTS_MAX } from "../state/fight";
import type { SessionState } from "../state/types";

export function emptyCasts(): SpellCastState {
  return {
    perTurn: new Map(),
    perTarget: new Map(),
    cooldowns: new Map(),
    lastCast: new Map(),
    ownTurns: 0,
  };
}

/** Aplica `fn` a la pelea; mismo `state` si no hay pelea o `fn` devuelve la misma. */
export function withFight(
  state: SessionState,
  fn: (fight: FightState) => FightState,
): SessionState {
  if (state.fight === null) return state;
  const fight = fn(state.fight);
  return fight === state.fight ? state : { ...state, fight };
}

/** Parchea un luchador si existe; mismo `state` si no. */
export function patchFighter(
  state: SessionState,
  id: number,
  patch: Partial<FighterState> | ((f: FighterState) => Partial<FighterState>),
): SessionState {
  return withFight(state, (fight) => {
    const f = fight.fighters.get(id);
    if (f === undefined) return fight;
    const next = { ...f, ...(typeof patch === "function" ? patch(f) : patch) };
    return { ...fight, fighters: new Map(fight.fighters).set(id, next) };
  });
}

/** Parchea un actor si existe. */
export function patchActor(
  state: SessionState,
  id: number,
  patch: Partial<
    SessionState["actors"] extends ReadonlyMap<number, infer A> ? A : never
  >,
): SessionState {
  const actor = state.actors.get(id);
  if (actor === undefined) return state;
  return {
    ...state,
    actors: new Map(state.actors).set(id, { ...actor, ...patch }),
  };
}

/**
 * Cambio de celda sin animación (I3): luchador y actor a la vez; el `movement` del actor se anula
 * y `dir` solo cambia si se pasa.
 */
export function placeFighter(
  state: SessionState,
  id: number,
  cell: number,
  dir?: number,
): SessionState {
  const withDir = dir === undefined ? {} : { dir };
  const next = patchFighter(state, id, { cell, ...withDir });
  return patchActor(next, id, { cell, movement: null, ...withDir });
}

/** Añade un evento (último `seq + 1`) y recorta a los últimos `FIGHT_EVENTS_MAX`. */
export function pushEvent(
  state: SessionState,
  actorId: number | null,
  action: FightEvent["action"],
  now: number,
): SessionState {
  return withFight(state, (fight) => {
    const seq = fight.eventSeq + 1;
    const events = [...fight.events, { seq, at: now, actorId, action }];
    if (events.length > FIGHT_EVENTS_MAX) {
      events.splice(0, events.length - FIGHT_EVENTS_MAX);
    }
    return { ...fight, events, eventSeq: seq };
  });
}

/** Sustituye los contadores de lanzamiento del luchador `id`. */
export function setCasts(
  fight: FightState,
  id: number,
  casts: SpellCastState,
): FightState {
  return { ...fight, spellCasts: new Map(fight.spellCasts).set(id, casts) };
}

export function withPendingFight(
  state: SessionState,
  patch: Partial<SessionState["pending"]["fight"]>,
): SessionState {
  return {
    ...state,
    pending: { ...state.pending, fight: { ...state.pending.fight, ...patch } },
  };
}

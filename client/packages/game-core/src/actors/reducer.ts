/**
 * Estado de actores de la sesión (sprint 13). `reduce.ts` (T1) ya enruta aquí `actor.list`,
 * `actor.direction` y el `map.data` que cambia de mapa. Reglas (T3): `sprints/sprint-13-actores.md`,
 * T3 paso 2, y `Actor` en `types.ts`.
 */

import type { PacketOf } from "@dc/protocol";

import type { SessionState } from "../state/types";
import type { Actor } from "./types";

/** Mapa vacío compartido (no se muta nunca). */
export const NO_ACTORS: ReadonlyMap<number, Actor> = new Map();

/**
 * Aplica las entradas de `GM` de la última a la primera: alta (celda `-1` = la del actor del
 * personaje local), re-creación con `addedSeq` nuevo y baja (también la del propio personaje). Un
 * actor recién llegado que es el personaje local corrige los actores guardados con celda `-1`.
 * Devuelve el mismo `state` si nada cambia (sprint 13, T3).
 */
export function reduceActorList(
  state: SessionState,
  packet: PacketOf<"actor.list">,
): SessionState {
  const ownId = state.character?.id;
  let actors: Map<number, Actor> | null = null;
  const current = (): ReadonlyMap<number, Actor> => actors ?? state.actors;
  const writable = (): Map<number, Actor> => {
    actors ??= new Map(state.actors);
    return actors;
  };

  for (let i = packet.entries.length - 1; i >= 0; i--) {
    const entry = packet.entries[i];
    if (entry === undefined) continue;
    if (entry.op === "remove") {
      if (current().has(entry.id)) writable().delete(entry.id);
      continue;
    }
    const wire = entry.actor;
    const own = ownId === undefined ? undefined : current().get(ownId);
    const cell = wire.cell === -1 && own !== undefined ? own.cell : wire.cell;
    // `1 + max(addedSeq presentes, 0)`, contando al actor que se sustituye.
    let seq = 0;
    for (const a of current().values()) if (a.addedSeq > seq) seq = a.addedSeq;
    const map = writable();
    map.set(wire.id, {
      id: wire.id,
      cell,
      dir: wire.dir,
      kind: wire.type,
      wire,
      addedSeq: seq + 1,
      movement: null,
      anim: null,
    });
    // Llega el personaje local: los actores que esperaban su celda la reciben.
    if (wire.id === ownId && cell !== -1) {
      for (const [id, a] of map) {
        if (id !== wire.id && a.cell === -1) map.set(id, { ...a, cell });
      }
    }
  }
  return actors === null ? state : { ...state, actors };
}

/** `eD`: cambia `dir` si el actor existe; si no, mismo `state`. */
export function reduceActorDirection(
  state: SessionState,
  packet: PacketOf<"actor.direction">,
): SessionState {
  const actor = state.actors.get(packet.id);
  if (actor === undefined || actor.dir === packet.dir) return state;
  const actors = new Map(state.actors);
  actors.set(packet.id, { ...actor, dir: packet.dir });
  return { ...state, actors };
}

/**
 * Tras un `GDM` corto (`prev` antes, `next` después): si el id del mapa cambia, vacía `actors`
 * (los `GM` del mapa nuevo llegan tras `GI`); con el mismo mapa los conserva, como el Flash
 * (`dofus/aks/Game.as:543-557` no recarga el mapa si el id coincide). Hecho en T1 porque
 * `reduce.ts` lo llama en cada `map.data`; el test `actors: cleared on new map` es de T3.
 */
export function clearActorsOnNewMap(
  prev: SessionState,
  next: SessionState,
): SessionState {
  if (next.actors.size === 0) return next;
  if (prev.map !== null && next.map !== null && prev.map.id === next.map.id) {
    return next;
  }
  return { ...next, actors: NO_ACTORS };
}

/**
 * Extras de escena del mapa (sprint 32, T4.2): `Gc`, `Gt` y `GDO` (estado en `state/mapScene.ts`)
 * y los dos paquetes de actor `Oa` y `eUK` (sobre `SessionState.actors`). Todos devuelven el mismo
 * `state` si nada cambia.
 */

import type { ActorWire, PacketOf } from "@dc/protocol";
import { pushEvent } from "../fight/util";
import type { MapSceneState } from "../state/mapScene";
import { createMapSceneState } from "../state/mapScene";
import type { SessionState } from "../state/types";

function withScene(state: SessionState, mapScene: MapSceneState): SessionState {
  return { ...state, world: { ...state.world, mapScene } };
}

/** `Gc+`: alta o sustitución de las espadas de la pelea. */
export function reduceFightFlagAdd(
  state: SessionState,
  packet: PacketOf<"map.fightFlagAdd">,
): SessionState {
  const scene = state.world.mapScene;
  const fightFlags = new Map(scene.fightFlags);
  fightFlags.set(packet.fightId, {
    fightId: packet.fightId,
    type: packet.type,
    sides: packet.sides,
  });
  return withScene(state, { ...scene, fightFlags });
}

/** `Gc-`: quita las espadas y los miembros de sus dos equipos. */
export function reduceFightFlagRemove(
  state: SessionState,
  packet: PacketOf<"map.fightFlagRemove">,
): SessionState {
  const scene = state.world.mapScene;
  const flag = scene.fightFlags.get(packet.fightId);
  if (flag === undefined) return state;
  const fightFlags = new Map(scene.fightFlags);
  fightFlags.delete(packet.fightId);
  const fightTeams = new Map(scene.fightTeams);
  for (const side of flag.sides) fightTeams.delete(side.id);
  return withScene(state, { ...scene, fightFlags, fightTeams });
}

/** `Gt`: un luchador entra en (o sale de) un equipo. Sin duplicados por id. */
export function reduceFightTeam(
  state: SessionState,
  packet: PacketOf<"map.fightTeam">,
): SessionState {
  const scene = state.world.mapScene;
  const current = scene.fightTeams.get(packet.teamId) ?? [];
  const others = current.filter((m) => m.id !== packet.member.id);
  const members = packet.op === "add" ? [...others, packet.member] : others;
  if (packet.op === "remove" && others.length === current.length) return state;
  const fightTeams = new Map(scene.fightTeams);
  if (members.length === 0) fightTeams.delete(packet.teamId);
  else fightTeams.set(packet.teamId, members);
  return withScene(state, { ...scene, fightTeams });
}

/**
 * `GDO+` / `GDO-`: objetos por celda (un objeto por celda; el último gana). `GDO+<celda>;0;0` (plantilla 0)
 * es quitar el objeto del cercado (`Ro`, `game/GameClient.java:9986-9987`).
 */
export function reduceGroundObjects(
  state: SessionState,
  packet: PacketOf<"map.groundObjects">,
): SessionState {
  const scene = state.world.mapScene;
  const removes = (o: { templateId: number }): boolean =>
    packet.op === "remove" || o.templateId === 0;
  if (packet.objects.every(removes)) {
    if (!packet.objects.some((o) => scene.groundObjects.has(o.cell))) {
      return state;
    }
  }
  const groundObjects = new Map(scene.groundObjects);
  for (const object of packet.objects) {
    if (packet.op === "add" && object.templateId !== 0) {
      groundObjects.set(object.cell, object);
    } else groundObjects.delete(object.cell);
  }
  return withScene(state, { ...scene, groundObjects });
}

/**
 * `Gf`: guarda la última celda marcada por el luchador y, en pelea, añade el hito `flag` (sprint 50,
 * H43): `fightFx` pinta la bandera de `clips/flag.swf` y `fightLog` escribe `PLAYER_SET_FLAG`, cada
 * vez que llega, aunque la celda se repita (`Game.as:onFlag`). Fuera de pelea, misma marca: mismo
 * `state`.
 */
export function reduceCellMark(
  state: SessionState,
  packet: PacketOf<"map.cellMark">,
  now: number,
): SessionState {
  const scene = state.world.mapScene;
  const marked =
    scene.cellMarks.get(packet.fighterId) === packet.cell
      ? state
      : withScene(state, {
          ...scene,
          cellMarks: new Map(scene.cellMarks).set(
            packet.fighterId,
            packet.cell,
          ),
        });
  if (state.fight === null) return marked;
  return pushEvent(
    marked,
    packet.fighterId,
    { t: "flag", id: packet.fighterId, cell: packet.cell },
    now,
  );
}

/** `GDE`: fotograma del objeto externo de cada celda (`setObjectExternalFrame`, `GameIn.as:758-773`). */
export function reduceExternalFrames(
  state: SessionState,
  packet: PacketOf<"map.externalFrames">,
): SessionState {
  const scene = state.world.mapScene;
  const prev = scene.externalFrames ?? new Map<number, number>();
  if (packet.entries.every((e) => prev.get(e.cell) === e.frame)) return state;
  const externalFrames = new Map(prev);
  for (const e of packet.entries) externalFrames.set(e.cell, e.frame);
  return withScene(state, { ...scene, externalFrames });
}

/** Cada `GDM` corto vacía la escena: los paquetes del mapa nuevo llegan después. */
export function clearMapSceneOnNewMap(state: SessionState): SessionState {
  const { fightFlags, fightTeams, groundObjects, cellMarks, externalFrames } =
    state.world.mapScene;
  if (
    fightFlags.size +
      fightTeams.size +
      groundObjects.size +
      cellMarks.size +
      (externalFrames?.size ?? 0) ===
    0
  ) {
    return state;
  }
  return withScene(state, createMapSceneState());
}

/**
 * `Oa`: sustituye los accesorios del `wire` del actor (mismo formato que el campo del `GM`).
 * Actores sin accesorios (PNJ, recaudadores...) o ausentes: mismo `state`.
 */
export function reduceActorAccessories(
  state: SessionState,
  packet: PacketOf<"actor.accessories">,
): SessionState {
  const actor = state.actors.get(packet.id);
  if (actor === undefined || !("accessories" in actor.wire)) return state;
  const wire = { ...actor.wire, accessories: packet.accessories } as ActorWire;
  const actors = new Map(state.actors);
  actors.set(packet.id, { ...actor, wire });
  return { ...state, actors };
}

/**
 * `eUK`: guarda el último gesto del actor. El `0` se guarda (no se borra) para que tape el gesto
 * con el que llegó en el `GM` (sprint 51, `selectWorldActors`).
 */
export function reduceActorEmote(
  state: SessionState,
  packet: PacketOf<"actor.emote">,
): SessionState {
  const actor = state.actors.get(packet.id);
  if (actor === undefined || actor.emote === packet.emote) return state;
  const actors = new Map(state.actors);
  actors.set(packet.id, { ...actor, emote: packet.emote });
  return { ...state, actors };
}

/** `fL`: peleas del mapa (sprint 47, H18). */
export function reduceFightList(
  state: SessionState,
  packet: PacketOf<"fight.list">,
): SessionState {
  const scene = state.world.mapScene;
  return withScene(state, { ...scene, fightList: packet.fights });
}

/** `fD`: luchadores de una pelea. */
export function reduceFightDetails(
  state: SessionState,
  packet: PacketOf<"fight.details">,
): SessionState {
  const scene = state.world.mapScene;
  const fightDetails = new Map(scene.fightDetails);
  fightDetails.set(packet.id, packet.teams);
  return withScene(state, { ...scene, fightDetails });
}

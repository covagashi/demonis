/**
 * Reducer de mapa: `GDM` corto, `GDM` completo y `GDK`
 * (02-game/src/common/SocketManager.java:332-355). El corto deja la cabecera con `keyHex` y
 * `loaded`; el completo, respuesta a `GD`, añade la rejilla (sprint 11).
 */

import type { PacketOf } from "@dc/protocol";

import { buildMapState } from "../map/mapState";
import type { SessionState } from "../state/types";

export function reduceMapData(
  state: SessionState,
  packet: PacketOf<"map.data">,
): SessionState {
  if (state.phase !== "entering" && state.phase !== "world") return state;
  return {
    ...state,
    map: {
      id: packet.mapId,
      date: packet.date,
      keyHex: packet.key,
      loaded: false,
      objectFrames: new Map(),
      objectInteractive: new Map(),
    },
  };
}

/**
 * `GDM` completo: añade la rejilla a la cabecera del mismo mapa. Se ignora si no es el mapa
 * actual (respuesta tardía de un `GD` anterior a un cambio de mapa). Si el dato no se puede
 * decodificar ni con la clave del `GDM` corto, la cabecera se conserva con `error` y sin rejilla.
 */
export function reduceMapDataFull(
  state: SessionState,
  packet: PacketOf<"map.dataFull">,
): SessionState {
  if (state.phase !== "entering" && state.phase !== "world") return state;
  const prev = state.map;
  if (prev !== null && prev.id !== packet.mapId) return state;
  const header = {
    id: packet.mapId,
    date: packet.date,
    keyHex: prev?.keyHex ?? "",
    loaded: prev?.loaded ?? false,
    // Un `GDF` entre el `GDM` corto y el completo sobrevive al completo.
    objectFrames: prev?.objectFrames ?? new Map<number, number>(),
    objectInteractive: prev?.objectInteractive ?? new Map<number, boolean>(),
  };
  const built = buildMapState(packet, header.keyHex);
  return {
    ...state,
    map: built.ok
      ? { ...header, ...built.grid }
      : { ...header, error: built.error },
  };
}

/**
 * `GDF`: estado de los objetos interactivos (`common/SocketManager.java:1780-1788`). Se ignora sin
 * mapa o fuera de `entering`/`world`. Por entrada gana la última; un `GDF` sin tercer campo no toca
 * la interactividad previa. Mapas nuevos solo si algo cambia; si no, el mismo `state`.
 */
export function reduceMapObjectFrames(
  state: SessionState,
  packet: PacketOf<"map.objectFrames">,
): SessionState {
  if (state.phase !== "entering" && state.phase !== "world") return state;
  const map = state.map;
  if (map === null) return state;
  let frames: Map<number, number> | null = null;
  let interactive: Map<number, boolean> | null = null;
  for (const entry of packet.entries) {
    if ((frames ?? map.objectFrames).get(entry.cell) !== entry.frame) {
      frames ??= new Map(map.objectFrames);
      frames.set(entry.cell, entry.frame);
    }
    if (
      entry.interactive !== undefined &&
      (interactive ?? map.objectInteractive).get(entry.cell) !==
        entry.interactive
    ) {
      interactive ??= new Map(map.objectInteractive);
      interactive.set(entry.cell, entry.interactive);
    }
  }
  if (frames === null && interactive === null) return state;
  return {
    ...state,
    map: {
      ...map,
      objectFrames: frames ?? map.objectFrames,
      objectInteractive: interactive ?? map.objectInteractive,
    },
  };
}

export function reduceMapLoaded(state: SessionState): SessionState {
  if (state.phase === "entering") {
    return {
      ...state,
      phase: "world",
      map: state.map === null ? null : { ...state.map, loaded: true },
    };
  }
  if (state.phase === "world" && state.map !== null && !state.map.loaded) {
    return { ...state, map: { ...state.map, loaded: true } };
  }
  return state;
}

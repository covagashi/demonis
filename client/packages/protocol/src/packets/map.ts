import type { FamilyEntry } from "../entry";
import { at, fail, int, nonEmpty, rest } from "../fields";

/**
 * Familia `map`. Fuentes relativas a `02-game/src/`.
 * Formatos exactos: sprints/sprint-02-protocolo-base.md, T5.
 *
 * `GDM` tiene una sola entrada (`kind: "map.data"`, `also: ["map.dataFull"]`) que decide por
 * número de campos tras partir la línea entera por `|`: 4 campos = corto, 13 = largo, otro
 * número = malformed.
 */

/** `GDM|<id>|<fecha>|<claveHex>`, clave vacía si el mapa no va cifrado (`common/SocketManager.java:332-336`). */
export interface MapDataPacket {
  kind: "map.data";
  mapId: number;
  date: string;
  key: string;
}

/**
 * `GDM|<id>|<fecha>||<w>|<h>|<bg>|<música>|<ambiente>|<exterior int>|<capabilities>|<mapData>|1`,
 * respuesta a `GD` (`common/SocketManager.java:338-349`; `area/map/GameMap.java:1150-1152`).
 * `outdoor` = `exterior != 0`; el último campo (`1`) se ignora.
 */
export interface MapDataFullPacket {
  kind: "map.dataFull";
  mapId: number;
  date: string;
  width: number;
  height: number;
  backgroundId: number;
  musicId: number;
  ambianceId: number;
  outdoor: boolean;
  capabilities: number;
  /** Tal cual llega; se descifra y decodifica en el sprint 11 (C5). */
  mapData: string;
}

/** `GDK` (`common/SocketManager.java:351-355`). */
export interface MapLoadedPacket {
  kind: "map.loaded";
}

/** `fC<n>` (`common/SocketManager.java:479-483,511-515`). */
export interface MapFightCountPacket {
  kind: "map.fightCount";
  count: number;
}

/**
 * Una entrada de `GDF`: `<cell>;<frame>[;<interactive>]`. `interactive` solo existe si la entrada
 * trae tercer campo (`=== "1"`); las puertas (`GDF|294;2`) no lo traen.
 */
export interface MapObjectFrameEntry {
  cell: number;
  frame: number;
  interactive?: boolean;
}

/**
 * `GDF`: estado de los objetos interactivos del mapa. Llega vacío (`GDF`), con entradas
 * (`GDF|170;1;1|230;1;1`), de puertas sin tercer campo (`GDF|294;2|309;2`) y, en pelea, con `|`
 * final (`GDF|294;1;0|336;1;0|`). Las entradas vacías se ignoran
 * (`common/SocketManager.java:1780-1788`; `area/map/GameMap.java:1662-1667`).
 */
export interface MapObjectFramesPacket {
  kind: "map.objectFrames";
  entries: MapObjectFrameEntry[];
}

/**
 * `GDD<máscara>`: capacidades del mapa tras cargarlo (`game/GameClient.java:7354`;
 * `area/map/GameMap.java:1090-1115`, `getCapabilitiesCompiled`). Bits: 1 sin agresión, 2 arena,
 * 4 mazmorra, 8 sin desafío, 16 sin recaudador, 32 sin mercante, 64 solo abonados, 128 sin
 * prisma, 256 sin guardar teletransporte, 512 sin teletransporte.
 */
export interface MapCapabilitiesPacket {
  kind: "map.capabilities";
  mask: number;
  noAggression: boolean;
  arena: boolean;
  dungeon: boolean;
  noChallenge: boolean;
  noCollector: boolean;
  noMerchant: boolean;
  subscribersOnly: boolean;
  noPrism: boolean;
  noSaveTeleport: boolean;
  noTeleport: boolean;
}

export type MapPacket =
  | MapDataPacket
  | MapDataFullPacket
  | MapLoadedPacket
  | MapFightCountPacket
  | MapObjectFramesPacket
  | MapCapabilitiesPacket;

// common/SocketManager.java:332-349; area/map/GameMap.java:1150-1152
function parseData(line: string): MapDataPacket | MapDataFullPacket {
  const f = line.split("|");
  if (f.length === 4) {
    return {
      kind: "map.data",
      mapId: int(f[1], "GDM.mapId"),
      date: nonEmpty(f[2], "GDM.date"),
      // Vacía en los mapas sin cifrar (`maps.key` = '': 2.677 de 11.911 en la BD 1.8.102).
      key: at(f, 3, "GDM"),
    };
  }
  if (f.length === 13) {
    return {
      kind: "map.dataFull",
      mapId: int(f[1], "GDM.mapId"),
      date: nonEmpty(f[2], "GDM.date"),
      width: int(f[4], "GDM.width"),
      height: int(f[5], "GDM.height"),
      backgroundId: int(f[6], "GDM.backgroundId"),
      musicId: int(f[7], "GDM.musicId"),
      ambianceId: int(f[8], "GDM.ambianceId"),
      outdoor: int(f[9], "GDM.outdoor") !== 0,
      capabilities: int(f[10], "GDM.capabilities"),
      mapData: at(f, 11, "GDM"),
    };
  }
  return fail(`GDM: se esperaban 4 o 13 campos, llegaron ${f.length}`);
}

// common/SocketManager.java:351-355
function parseLoaded(): MapLoadedPacket {
  return { kind: "map.loaded" };
}

// common/SocketManager.java:479-483,511-515
function parseFightCount(line: string): MapFightCountPacket {
  return { kind: "map.fightCount", count: int(rest(line, "fC"), "fC.count") };
}

// SocketManager.java:1783
function parseObjectFrames(line: string): MapObjectFramesPacket {
  const body = rest(line, "GDF");
  if (body === "") return { kind: "map.objectFrames", entries: [] };
  if (!body.startsWith("|")) fail("GDF: se esperaba `|` tras el prefijo");
  const entries: MapObjectFrameEntry[] = [];
  for (const raw of body.slice(1).split("|")) {
    if (raw === "") continue;
    const f = raw.split(";");
    if (f.length < 2) fail("GDF: la entrada necesita celda y frame");
    const cell = int(f[0], "GDF.cell");
    if (cell < 0) fail("GDF.cell: negativa");
    const frame = int(f[1], "GDF.frame");
    if (frame < 1) fail("GDF.frame: menor que 1");
    entries.push(
      f.length >= 3
        ? { cell, frame, interactive: f[2] === "1" }
        : { cell, frame },
    );
  }
  return { kind: "map.objectFrames", entries };
}

// game/GameClient.java:7354; area/map/GameMap.java:1090-1115
function parseCapabilities(line: string): MapCapabilitiesPacket {
  const mask = int(rest(line, "GDD"), "GDD.mask");
  if (mask < 0 || mask > 0xffff) fail("GDD.mask: fuera de rango");
  const has = (bit: number) => (mask & bit) !== 0;
  return {
    kind: "map.capabilities",
    mask,
    noAggression: has(1),
    arena: has(2),
    dungeon: has(4),
    noChallenge: has(8),
    noCollector: has(16),
    noMerchant: has(32),
    subscribersOnly: has(64),
    noPrism: has(128),
    noSaveTeleport: has(256),
    noTeleport: has(512),
  };
}

/** Entradas de la familia (`GDM`, `GDK`, `GDF`, `fC`, `GDD`). */
export const MAP_ENTRIES: readonly FamilyEntry<MapPacket>[] = [
  {
    prefix: "GDD",
    kind: "map.capabilities",
    source: "game/GameClient.java:7354; area/map/GameMap.java:1090-1115",
    parse: parseCapabilities,
  },
  {
    prefix: "GDM",
    kind: "map.data",
    also: ["map.dataFull"],
    source:
      "common/SocketManager.java:332-349; area/map/GameMap.java:1150-1152",
    parse: parseData,
  },
  {
    prefix: "GDK",
    kind: "map.loaded",
    source: "common/SocketManager.java:351-355",
    parse: parseLoaded,
  },
  {
    prefix: "GDF",
    kind: "map.objectFrames",
    source:
      "common/SocketManager.java:1780-1788; area/map/GameMap.java:1662-1667",
    parse: parseObjectFrames,
  },
  {
    prefix: "fC",
    kind: "map.fightCount",
    source: "common/SocketManager.java:479-483,511-515",
    parse: parseFightCount,
  },
];

import type { FamilyEntry } from "../entry";
import { at, fail, int, nonEmpty, rest, splitExact } from "../fields";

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
 * respuesta a `GD` (`common/SocketManager.java:338-349`; `area/map/GameMap.java:1159-1161`).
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
 * (`common/SocketManager.java:1780-1788`; `area/map/GameMap.java:1671-1676`).
 */
export interface MapObjectFramesPacket {
  kind: "map.objectFrames";
  entries: MapObjectFrameEntry[];
}

/** Un bando de las espadas de pelea: `<id>;<celda>;<tipoEquipo>;<alineación>`. */
export interface MapFightFlagSide {
  /** Id del jefe del bando (jugador, grupo de monstruos, recaudador; negativo en monstruos). */
  id: number;
  cell: number;
  /** `0` jugador, `1` monstruos, `3` recaudador (`Fight.java:495,760`). */
  teamType: number;
  /** Alineación del bando; `-1` si no tiene. */
  alignment: number;
}

/**
 * `Gc+<idPelea>;<tipo>|<bando 1>|<bando 2>`: espadas de una pelea en el mapa
 * (`GAME_SEND_GAME_ADDFLAG_PACKET_TO_MAP`, `common/SocketManager.java:519-532`; llamadas en
 * `fight/Fight.java:203,329,495,760,855`). `type` es el `arg1`: `0` duelo o agresión, `4` contra
 * monstruos, `5` contra recaudador.
 */
export interface MapFightFlagAddPacket {
  kind: "map.fightFlagAdd";
  fightId: number;
  type: number;
  sides: readonly [MapFightFlagSide, MapFightFlagSide];
}

/** `Gc-<idPelea>`: quita las espadas (`common/SocketManager.java:534-539`). */
export interface MapFightFlagRemovePacket {
  kind: "map.fightFlagRemove";
  fightId: number;
}

/** Miembro de un equipo de las espadas: `<id>;<nombre>;<nivel>`. */
export interface MapFightTeamMember {
  id: number;
  name: string;
  level: number;
}

/**
 * `Gt<idEquipo>|+<id>;<nombre>;<nivel>` / `Gt<idEquipo>|-<id>;<nombre>;<nivel>`: un luchador entra
 * o sale del equipo cuya espada se ve en el mapa (`common/SocketManager.java:541-562`). El id del
 * equipo es el del jefe del bando (el de `Gc+`).
 */
export interface MapFightTeamPacket {
  kind: "map.fightTeam";
  teamId: number;
  op: "add" | "remove";
  member: MapFightTeamMember;
}

/**
 * Objeto en una celda: `<celda>;<plantilla>;<modo>[;<durabilidad>;<clave>]`. `mode` `0` = objeto
 * del suelo, `1` = objeto del cercado (`area/map/GameMap.java:2238-2262`). El par opcional va tal
 * cual lo escribe `getObjDurable` (`value;key`), sin interpretar.
 */
export interface MapGroundObject {
  cell: number;
  templateId: number;
  mode: number;
  durability?: readonly [number, number];
}

/**
 * `GDO+<objeto>[|<objeto>...]` / `GDO-<objeto>`: objetos del suelo o del cercado que aparecen o
 * desaparecen (`common/SocketManager.java:2125-2138`, `693-698`; `area/map/GameMap.java:2238-2262`).
 */
export interface MapGroundObjectsPacket {
  kind: "map.groundObjects";
  op: "add" | "remove";
  objects: readonly MapGroundObject[];
}

/**
 * `Gf<idLuchador>|<celda>`: marca una celda en la pelea para el equipo
 * (`common/SocketManager.java:1904-1921`, `GAME_SEND_FIGHT_SHOW_CASE` y su variante por equipos;
 * `dynamic/Start.java:79,82` lo manda con id `-1`). El id es el del luchador que señala y puede
 * ser negativo (monstruos).
 */
export interface MapCellMarkPacket {
  kind: "map.cellMark";
  fighterId: number;
  cell: number;
}

/**
 * `GDD<máscara>`: capacidades del mapa tras cargarlo (`server/game/src/game/handler/GamePackets.kt:1000`; Demonis 1.14.8 ya no lo envía;
 * `area/map/GameMap.java:1099-1124`, `getCapabilitiesCompiled`). Bits: 1 sin agresión, 2 arena,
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

/**
 * `GDE|<celda>;<fotograma>[|...]`: fotograma del objeto externo de una celda (sprint 52, H51).
 * Lo manda el cercado cuando un dragopavo come o duerme (`common/SocketManager.java:700-711`,
 * `entity/mount/Mount.kt:820,837,957,978`, siempre fotograma 4); el Flash hace
 * `setObjectExternalFrame` (`dofus/aks/extend/GameIn.as:758-773`).
 */
export interface MapExternalFramesPacket {
  kind: "map.externalFrames";
  entries: readonly { cell: number; frame: number }[];
}

export type MapPacket =
  | MapExternalFramesPacket
  | MapDataPacket
  | MapDataFullPacket
  | MapLoadedPacket
  | MapFightCountPacket
  | MapObjectFramesPacket
  | MapFightFlagAddPacket
  | MapFightFlagRemovePacket
  | MapFightTeamPacket
  | MapGroundObjectsPacket
  | MapCellMarkPacket
  | MapCapabilitiesPacket;

// common/SocketManager.java:332-349; area/map/GameMap.java:1159-1161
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

// common/SocketManager.java:700-711; dofus/aks/extend/GameIn.as:758-773
function parseExternalFrames(line: string): MapExternalFramesPacket {
  const body = rest(line, "GDE");
  if (!body.startsWith("|")) fail("GDE: se esperaba `|` tras el prefijo");
  const entries: { cell: number; frame: number }[] = [];
  for (const raw of body.slice(1).split("|")) {
    if (raw === "") continue;
    const [cell, frame] = splitExact(raw, ";", 2, "GDE");
    entries.push({
      cell: int(cell, "GDE.cell"),
      frame: int(frame, "GDE.frame"),
    });
  }
  return { kind: "map.externalFrames", entries };
}

function parseFlagSide(text: string, what: string): MapFightFlagSide {
  const f = text.split(";");
  if (f.length !== 4)
    fail(`${what}: se esperaban 4 campos, llegaron ${f.length}`);
  return {
    id: int(f[0], `${what}.id`),
    cell: int(f[1], `${what}.cell`),
    teamType: int(f[2], `${what}.teamType`),
    alignment: int(f[3], `${what}.alignment`),
  };
}

// common/SocketManager.java:519-532
function parseFightFlagAdd(line: string): MapFightFlagAddPacket {
  const f = rest(line, "Gc+").split("|");
  if (f.length !== 3) fail(`Gc+: se esperaban 3 trozos, llegaron ${f.length}`);
  const [fightId, type] = splitExact(f[0] ?? "", ";", 2, "Gc+");
  return {
    kind: "map.fightFlagAdd",
    fightId: int(fightId, "Gc+.fightId"),
    type: int(type, "Gc+.type"),
    sides: [
      parseFlagSide(f[1] ?? "", "Gc+.side1"),
      parseFlagSide(f[2] ?? "", "Gc+.side2"),
    ],
  };
}

// common/SocketManager.java:534-539
function parseFightFlagRemove(line: string): MapFightFlagRemovePacket {
  return {
    kind: "map.fightFlagRemove",
    fightId: int(rest(line, "Gc-"), "Gc-.fightId"),
  };
}

// common/SocketManager.java:541-562
function parseFightTeam(line: string): MapFightTeamPacket {
  const [teamId, body] = splitExact(rest(line, "Gt"), "|", 2, "Gt");
  const sign = body.charAt(0);
  if (sign !== "+" && sign !== "-") fail("Gt: se esperaba `+` o `-`");
  const [id, name, level] = splitExact(body.slice(1), ";", 3, "Gt.member");
  return {
    kind: "map.fightTeam",
    teamId: int(teamId, "Gt.teamId"),
    op: sign === "+" ? "add" : "remove",
    member: {
      id: int(id, "Gt.id"),
      name: nonEmpty(name, "Gt.name"),
      level: int(level, "Gt.level"),
    },
  };
}

// common/SocketManager.java:1904-1921
function parseCellMark(line: string): MapCellMarkPacket {
  const [fighterId, cell] = splitExact(rest(line, "Gf"), "|", 2, "Gf");
  return {
    kind: "map.cellMark",
    fighterId: int(fighterId, "Gf.fighterId"),
    cell: int(cell, "Gf.cell"),
  };
}

// common/SocketManager.java:2125-2138; area/map/GameMap.java:2238-2262
function parseGroundObjects(line: string): MapGroundObjectsPacket {
  const body = rest(line, "GDO");
  const sign = body.charAt(0);
  if (sign !== "+" && sign !== "-") fail("GDO: se esperaba `+` o `-`");
  const objects: MapGroundObject[] = [];
  for (const raw of body.slice(1).split("|")) {
    const f = raw.split(";");
    // `<celda>;<plantilla>;1;` sin durabilidad: `getObjDurable` devuelve "" si la celda no está en
    // `objDurab` (`area/map/GameMap.java:2246-2247,2254-2263`); revisión final del sprint 32.
    if (f.length === 4 && f[3] === "") f.pop();
    if (f.length !== 3 && f.length !== 5) {
      fail(`GDO: se esperaban 3 o 5 campos, llegaron ${f.length}`);
    }
    const base = {
      cell: int(f[0], "GDO.cell"),
      templateId: int(f[1], "GDO.templateId"),
      mode: int(f[2], "GDO.mode"),
    };
    objects.push(
      f.length === 5
        ? {
            ...base,
            durability: [int(f[3], "GDO.durability"), int(f[4], "GDO.key")],
          }
        : base,
    );
  }
  return {
    kind: "map.groundObjects",
    op: sign === "+" ? "add" : "remove",
    objects,
  };
}

// server/game/src/game/handler/GamePackets.kt:1000 (Demonis 1.14.8 ya no lo envía); area/map/GameMap.java:1099-1124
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

/** Entradas de la familia (`GDM`, `GDK`, `GDF`, `fC`, `GDD`, `Gc+`, `Gc-`, `Gt`, `GDO`, `Gf`). */
export const MAP_ENTRIES: readonly FamilyEntry<MapPacket>[] = [
  {
    prefix: "GDD",
    kind: "map.capabilities",
    source:
      "server/game/src/game/handler/GamePackets.kt:1000; area/map/GameMap.java:1099-1124",
    parse: parseCapabilities,
  },
  {
    prefix: "GDM",
    kind: "map.data",
    also: ["map.dataFull"],
    source:
      "common/SocketManager.java:332-349; area/map/GameMap.java:1159-1161",
    parse: parseData,
  },
  {
    prefix: "GDK",
    kind: "map.loaded",
    source: "common/SocketManager.java:351-355",
    parse: parseLoaded,
  },
  {
    prefix: "GDE",
    kind: "map.externalFrames",
    source: "common/SocketManager.java:700-711; entity/mount/Mount.kt:820",
    parse: parseExternalFrames,
  },
  {
    prefix: "GDF",
    kind: "map.objectFrames",
    source:
      "common/SocketManager.java:1780-1788; area/map/GameMap.java:1671-1676",
    parse: parseObjectFrames,
  },
  {
    prefix: "fC",
    kind: "map.fightCount",
    source: "common/SocketManager.java:479-483,511-515",
    parse: parseFightCount,
  },
  {
    prefix: "Gc+",
    kind: "map.fightFlagAdd",
    source: "common/SocketManager.java:519-532; fight/Fight.java:203",
    parse: parseFightFlagAdd,
  },
  {
    prefix: "Gc-",
    kind: "map.fightFlagRemove",
    source: "common/SocketManager.java:534-539",
    parse: parseFightFlagRemove,
  },
  {
    prefix: "Gt",
    kind: "map.fightTeam",
    source: "common/SocketManager.java:541-562",
    parse: parseFightTeam,
  },
  {
    prefix: "GDO",
    kind: "map.groundObjects",
    source:
      "common/SocketManager.java:693-698,2125-2138; area/map/GameMap.java:2238-2262",
    parse: parseGroundObjects,
  },
  {
    prefix: "Gf",
    kind: "map.cellMark",
    source: "common/SocketManager.java:1904-1921; dynamic/Start.java:79,82",
    parse: parseCellMark,
  },
];

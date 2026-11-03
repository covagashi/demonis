import type { FamilyEntry } from "../entry";
import { fail, int, rest, splitExact } from "../fields";

/**
 * Familia `zaap` (sprint 24 T2): zaap (`WC`, `WV`, `WUE`) y zaapi (`Wc`, `Wv`). Fuentes
 * relativas a `02-game/src/` (1.8.102). Los emisores `WU`, `Wu`, `WV` y `Wv` están en
 * `emit/zaap.ts`.
 */

export interface ZaapEntry {
  mapId: number;
  /** 0 para el mapa actual (`client/Player.java:5350-5373`). */
  cost: number;
}

/**
 * `WC<mapaGuardado>|<mapa>;<coste>|...`. El primer campo es el mapa de guardado, no el actual
 * (`client/Player.java:5350-5373`).
 */
export interface ZaapListPacket {
  kind: "zaap.list";
  saveMapId: number;
  entries: ZaapEntry[];
}

export interface ZaapiEntry {
  mapId: number;
  price: number;
}

/** `Wc<mapaActual>|<mapa>;<precio>|...|` con `|` final (`area/map/GameCase.java:1027-1057`). */
export interface ZaapiListPacket {
  kind: "zaap.zaapiList";
  currentMapId: number;
  entries: ZaapiEntry[];
}

/** `WV`: cierra el zaap (`common/SocketManager.java:2251-2255`). */
export interface ZaapClosePacket {
  kind: "zaap.close";
}

/** `Wv`: cierra el zaapi (`common/SocketManager.java:2263-2267`). */
export interface ZaapiClosePacket {
  kind: "zaap.zaapiClose";
}

/** `WUE`: destino no válido (`common/SocketManager.java:2269-2273`). */
export interface ZaapErrorPacket {
  kind: "zaap.error";
}

export type ZaapPacket =
  | ZaapListPacket
  | ZaapiListPacket
  | ZaapClosePacket
  | ZaapiClosePacket
  | ZaapErrorPacket;

function pairs(
  parts: readonly string[],
  what: string,
): Array<[number, number]> {
  const result: Array<[number, number]> = [];
  for (const part of parts) {
    const [map, value] = splitExact(part, ";", 2, what);
    result.push([int(map, `${what}.map`), int(value, `${what}.value`)]);
  }
  return result;
}

// common/SocketManager.java:2243-2247, client/Player.java:5350-5373
function parseList(line: string): ZaapListPacket {
  const [save, ...items] = rest(line, "WC").split("|");
  return {
    kind: "zaap.list",
    saveMapId: int(save, "WC.save"),
    entries: pairs(items, "WC.entry").map(([mapId, cost]) => ({ mapId, cost })),
  };
}

// common/SocketManager.java:2257-2261, area/map/GameCase.java:1027-1057
function parseZaapiList(line: string): ZaapiListPacket {
  const [current, ...items] = rest(line, "Wc").split("|");
  // Cada elemento acaba en `|`: el último trozo queda vacío y se ignora.
  const used = items[items.length - 1] === "" ? items.slice(0, -1) : items;
  return {
    kind: "zaap.zaapiList",
    currentMapId: int(current, "Wc.current"),
    entries: pairs(used, "Wc.entry").map(([mapId, price]) => ({
      mapId,
      price,
    })),
  };
}

function exact<P extends ZaapPacket>(
  prefix: string,
  packet: P,
): (line: string) => P {
  return (line) => {
    if (line !== prefix) fail(`${prefix}: sobran caracteres`);
    return { ...packet };
  };
}

/** Entradas de la familia (`WC`, `WV`, `WUE`, `Wc`, `Wv`). */
export const ZAAP_ENTRIES: readonly FamilyEntry<ZaapPacket>[] = [
  {
    prefix: "WC",
    kind: "zaap.list",
    source: "common/SocketManager.java:2243-2247",
    parse: parseList,
  },
  {
    prefix: "WV",
    kind: "zaap.close",
    source: "common/SocketManager.java:2251-2255",
    parse: exact("WV", { kind: "zaap.close" }),
  },
  {
    prefix: "WUE",
    kind: "zaap.error",
    source: "common/SocketManager.java:2269-2273",
    parse: exact("WUE", { kind: "zaap.error" }),
  },
  {
    prefix: "Wc",
    kind: "zaap.zaapiList",
    source: "common/SocketManager.java:2257-2261",
    parse: parseZaapiList,
  },
  {
    prefix: "Wv",
    kind: "zaap.zaapiClose",
    source: "common/SocketManager.java:2263-2267",
    parse: exact("Wv", { kind: "zaap.zaapiClose" }),
  },
];

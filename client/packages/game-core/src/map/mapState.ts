/**
 * Construcción de la rejilla del mapa a partir del `GDM` completo (sprint 11 T5).
 *
 * `GD` pide el mapa completo; el servidor responde con el `mapData` ya descifrado
 * (`02-game/src/common/SocketManager.java:338-349`, `game/GameClient.java:6326-6328`). Si la clave
 * del mapa en BD es inválida, el servidor captura la excepción y manda el dato todavía cifrado
 * (`area/map/GameMap.java:150-160`): en ese caso se descifra aquí con la clave del `GDM` corto.
 */

import type { PacketOf } from "@dc/protocol";

import {
  cellCountFor,
  decodeMapData,
  decryptMapData,
  MapDataError,
} from "../rules/mapdata";
import { applyModernTerrain } from "../rules/modernTerrain";
import type { MapGridData } from "../state/types";

export type BuildMapResult =
  | { ok: true; grid: MapGridData }
  | { ok: false; error: string };

/**
 * El dato cifrado son pares hexadecimales, que caen todos dentro de `HASH` (`0-9`, `a-f`, `A-F`):
 * pasaría el filtro de alfabeto de `decodeMapData` y daría el doble de celdas basura. Un
 * `mapData` real nunca es solo hexadecimal (cada celda lleva letras fuera de `a-f`).
 */
function looksEncrypted(data: string): boolean {
  return data.length % 2 === 0 && /^[0-9a-fA-F]+$/.test(data);
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/**
 * Decodifica el `mapData` del paquete; si aún está cifrado (o no pasa `decodeMapData`) lo
 * descifra con `fallbackKey` (la clave del `GDM` corto) y reintenta. Nunca lanza.
 */
export function buildMapState(
  packet: PacketOf<"map.dataFull">,
  fallbackKey = "",
): BuildMapResult {
  if (
    !Number.isInteger(packet.width) ||
    !Number.isInteger(packet.height) ||
    packet.width < 1 ||
    packet.height < 1
  ) {
    return {
      ok: false,
      error: `dimensiones inválidas ${packet.width}x${packet.height}`,
    };
  }
  let cells: ReturnType<typeof decodeMapData> | null = null;
  let firstError = "";
  if (!looksEncrypted(packet.mapData)) {
    try {
      cells = decodeMapData(packet.mapData);
    } catch (e) {
      if (!(e instanceof MapDataError)) throw e;
      firstError = e.message;
    }
  }
  if (cells === null && fallbackKey !== "") {
    try {
      cells = decodeMapData(decryptMapData(packet.mapData, fallbackKey));
    } catch (e) {
      if (!(e instanceof MapDataError)) throw e;
      firstError =
        firstError === "" ? e.message : `${firstError}; ${errorText(e)}`;
    }
  }
  if (cells === null) {
    return {
      ok: false,
      error:
        firstError === ""
          ? "mapData cifrado y sin clave para descifrarlo"
          : firstError,
    };
  }
  // Terreno moderno de la 1.8.102 (alturas de LdV y caminabilidad de pelea), con la condición de
  // `ModernTerrainCells.admits`: 15x21, fecha == revisión del catálogo (sprint 17 T3b).
  cells = applyModernTerrain(cells, {
    mapId: packet.mapId,
    date: packet.date,
    width: packet.width,
    height: packet.height,
  });
  return {
    ok: true,
    grid: {
      width: packet.width,
      height: packet.height,
      cellCount: cells.length,
      irregular: cells.length !== cellCountFor(packet.width, packet.height),
      backgroundId: packet.backgroundId,
      musicId: packet.musicId,
      ambianceId: packet.ambianceId,
      outdoor: packet.outdoor,
      capabilities: packet.capabilities,
      cells,
    },
  };
}

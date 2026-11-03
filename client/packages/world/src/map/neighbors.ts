/**
 * Prueba de continuidad visual (3-nov-2026, adelanta el T4 del sprint 38 solo en Incarnam): los
 * 8 mapas vecinos del actual, leídos de `proto/incarnam.json` (lo escribe
 * `tools/bot/scripts/proto-incarnam.ts`) en lugar del servidor. Sin el fichero no hay vecinos y
 * la vista queda como siempre.
 */

import type { WorldMapModel } from "@dc/game-core";
import { decodeMapData } from "@dc/game-core/rules";

/** Vecino a `(dx, dy)` casillas del mapa actual (`y` crece hacia el sur). */
export interface NeighborMap {
  map: WorldMapModel;
  dx: number;
  dy: number;
}

export interface NeighborSource {
  /** Vecinos del mapa; vacío si el mapa no está en la prueba. Nunca rechaza. */
  around(mapId: number): Promise<readonly NeighborMap[]>;
}

interface ProtoMap {
  x: number;
  y: number;
  width: number;
  height: number;
  backgroundId: number;
  mapData: string;
}

interface ProtoFile {
  maps: Record<string, ProtoMap>;
  grid: Record<string, number>;
}

const NO_FRAMES: ReadonlyMap<number, number> = new Map();
const NO_INTERACTIVE: ReadonlyMap<number, boolean> = new Map();

export function createProtoNeighborSource(
  baseUrl: string,
  fetchFn: typeof fetch = (...args) => fetch(...args),
): NeighborSource {
  let file: Promise<ProtoFile | null> | null = null;
  const models = new Map<number, WorldMapModel>();
  const load = (): Promise<ProtoFile | null> => {
    file ??= fetchFn(`${baseUrl}proto/incarnam.json`)
      .then((r) => (r.ok ? (r.json() as Promise<ProtoFile>) : null))
      .catch(() => null);
    return file;
  };
  const model = (id: number, p: ProtoMap): WorldMapModel | null => {
    const cached = models.get(id);
    if (cached !== undefined) return cached;
    try {
      const cells = decodeMapData(p.mapData);
      const m: WorldMapModel = {
        mapId: id,
        width: p.width,
        height: p.height,
        cellCount: cells.length,
        backgroundId: p.backgroundId,
        cells,
        objectFrames: NO_FRAMES,
        objectInteractive: NO_INTERACTIVE,
      };
      models.set(id, m);
      return m;
    } catch {
      return null;
    }
  };
  return {
    async around(mapId) {
      const data = await load();
      const self = data?.maps[mapId];
      if (data === null || self === undefined) return [];
      const out: NeighborMap[] = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const id = data.grid[`${self.x + dx},${self.y + dy}`];
          const p = id === undefined ? undefined : data.maps[id];
          const m = id === undefined || p === undefined ? null : model(id, p);
          if (m !== null) out.push({ map: m, dx, dy });
        }
      }
      return out;
    },
  };
}

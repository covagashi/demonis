/**
 * Mapas reales de `fixtures/maps/` como `WorldMapModel` y una `TileLibrary` falsa sin WebGL
 * (texturas con forma real de Pixi, sin imagen) para los tests del renderer.
 */

import type {
  BackgroundTexture,
  TileInfo,
  TileLayer,
  TileLibrary,
} from "@dc/assets-runtime";
import type { WorldMapModel } from "@dc/game-core";
import { decodeMapData, decryptMapData } from "@dc/game-core/rules";
import { Rectangle, Texture, TextureSource } from "pixi.js";

interface MapFixture {
  id: number;
  width: number;
  height: number;
  keyHex: string;
  mapDataHex: string;
}

const raw = import.meta.glob("../../../fixtures/maps/*.json", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** Fondo de cada mapa de prueba (`GDM` completo; medido en T1). */
const BACKGROUNDS: Record<number, number> = { 10000: 341, 6: 71, 7411: 71 };

export function loadWorldMap(
  id: number,
  frames: Iterable<[number, number]> = [],
  interactive: Iterable<[number, boolean]> = [],
): WorldMapModel {
  const entry = Object.entries(raw).find(([p]) => p.endsWith(`/${id}.json`));
  if (entry === undefined) throw new Error(`falta fixtures/maps/${id}.json`);
  const fx = JSON.parse(String(entry[1])) as MapFixture;
  const cells = decodeMapData(decryptMapData(fx.mapDataHex, fx.keyHex));
  return {
    mapId: id,
    width: fx.width,
    height: fx.height,
    cellCount: cells.length,
    backgroundId: BACKGROUNDS[id] ?? 0,
    cells,
    objectFrames: new Map(frames),
    objectInteractive: new Map(interactive),
  };
}

export interface FakeTiles extends TileLibrary {
  warnings: string[];
  /** Llamadas de retención y suelta por dueño, en orden (`load`, `loadBackground`, `release`). */
  ownerLog: Array<{ op: "load" | "release"; owner: object | undefined }>;
  /** Ids pedidos con `load`, por capa y en orden. */
  loads: Array<{ layer: TileLayer; ids: number[] }>;
  /** Ancla por defecto de la textura `n` (distinta por frame, para ver que se copia). */
  anchorOf(n: number): { x: number; y: number };
}

/**
 * Biblioteca falsa: todo id existe como `static` de 1 frame salvo los de `infos`. Cada textura
 * se llama `<capa>:<id>:<n>` y su ancla depende de `n`.
 */
export function fakeTiles(
  infos: Partial<Record<TileLayer, Record<number, Partial<TileInfo>>>> = {},
  options: { missing?: Partial<Record<TileLayer, number[]>> } = {},
): FakeTiles {
  const source = new TextureSource({ width: 64, height: 64, resolution: 2 });
  const cache = new Map<string, Texture>();
  const warnings: string[] = [];
  const ownerLog: FakeTiles["ownerLog"] = [];
  const loads: FakeTiles["loads"] = [];
  const anchorOf = (n: number) => ({ x: 0.1 * n, y: 0.05 * n });
  const info = (layer: TileLayer, id: number): TileInfo | undefined => {
    if (options.missing?.[layer]?.includes(id)) return undefined;
    return {
      kind: "static",
      frames: 1,
      originPx: [10, 20],
      sizePx: [40, 30],
      ...infos[layer]?.[id],
    };
  };
  const texture = (
    layer: TileLayer,
    id: number,
    n: number,
  ): Texture | undefined => {
    const i = info(layer, id);
    if (i === undefined) {
      warnings.push(`no existe ${layer} ${id}`);
      return undefined;
    }
    if (n < 1 || n > i.frames) {
      warnings.push(`fuera de rango ${layer} ${id} ${n}`);
      return undefined;
    }
    const key = `${layer}:${id}:${n}`;
    let tex = cache.get(key);
    if (tex === undefined) {
      tex = new Texture({
        source,
        frame: new Rectangle(0, 0, 16, 8),
        orig: new Rectangle(0, 0, 16, 8),
        defaultAnchor: anchorOf(n),
        label: key,
      });
      cache.set(key, tex);
    }
    return tex;
  };
  const bgTexture = new Texture({
    source,
    frame: new Rectangle(0, 0, 32, 32),
    label: "background",
  });
  return {
    warnings,
    ownerLog,
    loads,
    anchorOf,
    ready: async () => {},
    info,
    load: async (layer, ids, owner) => {
      ownerLog.push({ op: "load", owner });
      loads.push({ layer, ids: [...ids] });
    },
    loadBackground: async (_mapId, _bg, owner) => {
      ownerLog.push({ op: "load", owner });
    },
    release: (owner) => {
      ownerLog.push({ op: "release", owner });
    },
    memory: () => ({ bytes: 0, pinnedBytes: 0, pages: 0, images: 0 }),
    setCacheBudget: () => {},
    texture,
    background: (_mapId, backgroundId): BackgroundTexture | undefined =>
      backgroundId === 0
        ? undefined
        : {
            key: `${backgroundId}`,
            texture: bgTexture,
            originPx: [56, 20],
            sizePx: [907, 507],
          },
  };
}

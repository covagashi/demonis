import type { WorldMapData } from "@dc/game-core";
import { describe, expect, it, vi } from "vitest";

import {
  type Camera,
  cellFromPoint,
  centerOn,
  clampZoom,
  DEFAULT_ZOOM,
  MAP_H,
  MAP_W,
  overviewRect,
  showsOverview,
  tileRect,
  visibleTiles,
} from "../../src/panels/worldMap/draw";
import {
  TileCache,
  tileOf,
  tilesInView,
  type WorldMapTileIndex,
} from "../../src/panels/worldMap/tiles";

const MODEL = { minX: -30, minY: -60 } as unknown as WorldMapData;

const INDEX: WorldMapTileIndex = {
  v: 1,
  tileMaps: 15,
  tilePx: [600, 345],
  tiles: ["-1_-2", "0_-2", "-1_-1", "0_-1", "1_-1", "0_0"],
  overview: { x0: -1, y0: -2, cols: 3, rows: 3, width: 450, height: 259 },
};

describe("worldMap tiles", () => {
  it("worldMap: a map is 40 x 23 px at zoom 100 and the window opens at zoom 50, between 10 and 100 (MapNavigator.as)", () => {
    expect([MAP_W, MAP_H]).toEqual([40, 23]);
    expect(DEFAULT_ZOOM).toBe(0.5);
    expect(clampZoom(0)).toBe(0.1);
    expect(clampZoom(5)).toBe(1);
  });

  it("worldMap: centerOn and cellFromPoint use the 40 x 23 map cell", () => {
    const cam = centerOn(MODEL, 4, -19, 0.5);
    // 20 × 11,5 px por mapa a zoom 50: el centro del lienzo (388, 237) cae en el centro de 4,-19.
    expect(cellFromPoint(MODEL, cam, 388, 237)).toEqual({ x: 4, y: -19 });
    expect(cellFromPoint(MODEL, cam, 388 + 20, 237)).toEqual({ x: 5, y: -19 });
    expect(cellFromPoint(MODEL, cam, 388, 237 - 11.5)).toEqual({
      x: 4,
      y: -20,
    });
    expect(cellFromPoint(MODEL, cam, 388 - 9, 237 + 5)).toEqual({
      x: 4,
      y: -19,
    });
  });

  it("worldMap: tileOf floors negative coordinates (-1 is in tile -1, -15 too, -16 in -2)", () => {
    expect(tileOf(0, 0, 15)).toEqual({ tx: 0, ty: 0 });
    expect(tileOf(14, 14, 15)).toEqual({ tx: 0, ty: 0 });
    expect(tileOf(-1, -15, 15)).toEqual({ tx: -1, ty: -1 });
    expect(tileOf(-16, 15, 15)).toEqual({ tx: -2, ty: 1 });
  });

  it("worldMap: tile tx_ty sits at tx*15*wPage, ty*15*hPage, scaled by the zoom", () => {
    // Cámara con el mapa (0, 0) en el píxel (100, 50) del lienzo, a zoom 50.
    const cam: Camera = {
      zoom: 0.5,
      ox: 100 - (0 - MODEL.minX) * 20,
      oy: 50 - (0 - MODEL.minY) * 11.5,
    };
    expect(tileRect(MODEL, cam, 0, 0)).toEqual({
      x: 100,
      y: 50,
      w: 300,
      h: 172.5,
    });
    expect(tileRect(MODEL, cam, -1, -2)).toEqual({
      x: -200,
      y: -295,
      w: 300,
      h: 172.5,
    });
  });

  it("worldMap: tilesInView keeps only the present tiles touching the rectangle", () => {
    expect(tilesInView(INDEX, -3, -20, 2, -14).map((t) => t.name)).toEqual([
      "-1_-2",
      "0_-2",
      "-1_-1",
      "0_-1",
    ]);
    // Borde exacto: [0, 15) no toca la pieza 1.
    expect(tilesInView(INDEX, 0, 0, 15, 15).map((t) => t.name)).toEqual([
      "0_0",
    ]);
    expect(tilesInView(INDEX, 40, 40, 50, 50)).toEqual([]);
  });

  it("worldMap: visibleTiles follows the camera and the 776 x 474 view", () => {
    // Zoom 100 y el mapa (0, 0) en la esquina superior izquierda: caben 19,4 × 20,6 mapas.
    const cam: Camera = {
      zoom: 1,
      ox: -(0 - MODEL.minX) * 40,
      oy: -(0 - MODEL.minY) * 23,
    };
    expect(visibleTiles(MODEL, cam, INDEX).map((t) => t.name)).toEqual(["0_0"]);
    // 10 px más a la derecha y abajo: asoman la columna -1 y la fila -1 (y la 1_-1, a 19,15 mapas).
    const left: Camera = { ...cam, ox: cam.ox + 10, oy: cam.oy + 10 };
    expect(visibleTiles(MODEL, left, INDEX).map((t) => t.name)).toEqual([
      "-1_-1",
      "0_-1",
      "1_-1",
      "0_0",
    ]);
  });

  it("worldMap: the overview (a quarter of the tiles) is used up to zoom 25 and covers its tiles", () => {
    expect(showsOverview(0.1)).toBe(true);
    expect(showsOverview(0.25)).toBe(true);
    expect(showsOverview(0.3)).toBe(false);
    const cam: Camera = { zoom: 0.25, ox: 0, oy: 0 };
    // x0 = -1 → mapa -15, 15 mapas a la derecha de minX = -30, a 10 px por mapa.
    expect(overviewRect(MODEL, cam, INDEX)).toEqual({
      x: 150,
      y: (-30 + 60) * 5.75,
      w: 450,
      h: 258.75,
    });
  });

  it("worldMap: TileCache keeps at most max images and drops the least recently used", () => {
    const dropped: string[] = [];
    const load = vi.fn((name: string) => name);
    const cache = new TileCache<string>(2, load, (n) => dropped.push(n));
    cache.get("a");
    cache.get("b");
    cache.get("a");
    cache.get("c");
    expect(dropped).toEqual(["b"]);
    expect(cache.size).toBe(2);
    cache.get("a");
    expect(load).toHaveBeenCalledTimes(3);
    cache.clear();
    expect(dropped).toEqual(["b", "c", "a"]);
    expect(cache.size).toBe(0);
  });
});

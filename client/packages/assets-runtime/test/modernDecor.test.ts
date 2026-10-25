import { describe, expect, it } from "vitest";

import { createModernDecorSource } from "../src/modernDecor";
import type { TileLibrary, TileLibraryOptions } from "../src/tileTypes";

const BASE = "test://assets/";

const cell = (g: number, o: number) => ({
  layerGroundNum: g,
  layerObject1Num: 0,
  layerObject2Num: o,
});

/** Mapa 15x21 cuyo `graphics` es `[i % 3, 0]` salvo la celda 0 (`[1, 1000]`). */
function graphics(): [number, number][] {
  return Array.from({ length: 595 }, (_, i): [number, number] =>
    i === 0 ? [1, 1000] : [i % 3, 0],
  );
}

function mapOf(mapId: number, g = graphics()) {
  return { mapId, width: 15, height: 21, cells: g.map(([a, b]) => cell(a, b)) };
}

function rig(options: { failMap?: boolean; noIndex?: boolean } = {}) {
  const urls: string[] = [];
  const warnings: string[] = [];
  const libraries: Array<{ base: string; options: TileLibraryOptions }> = [];
  const source = createModernDecorSource(BASE, {
    warn: (m) => warnings.push(m),
    json: async (url) => {
      urls.push(url);
      if (url.endsWith("modern-terrain/index.json")) {
        if (options.noIndex) throw new Error("HTTP 404 al pedir index.json");
        return { schema: 1, maps: { "20605": {}, "20620": {} } };
      }
      if (options.failMap) throw new Error("HTTP 500");
      return {
        schema: 1,
        mapId: 20605,
        graphics: graphics(),
        floors: { "12": 330 },
        suns: [7, 289, 348, 570],
        foreground: 0,
      };
    },
    createLibrary: (base, opts) => {
      libraries.push({ base, options: opts });
      return { ready: async () => {} } as unknown as TileLibrary;
    },
  });
  return { source, urls, warnings, libraries };
}

describe("modern decor source (sprint 29, T13)", () => {
  it("gives the map library, foreground, suns and ground levels of an admitted map", async () => {
    const r = rig();
    const decor = await r.source.decorFor(mapOf(20605));
    expect(decor).not.toBeNull();
    expect(decor?.foregroundObject).toBe(0);
    expect(decor?.suns).toEqual([7, 289, 348, 570]);
    expect([...(decor?.groundLevels ?? [])]).toEqual([
      [12, 7 + (330 * 27) / 860],
    ]);
    expect(r.libraries).toEqual([
      {
        base: `${BASE}demonis/modern-terrain/20605/`,
        options: expect.objectContaining({ cacheBudgetBytes: 0 }),
      },
    ]);
    // Segunda vez: misma biblioteca y sin volver a leer nada.
    const again = await r.source.decorFor(mapOf(20605));
    expect(again?.tiles).toBe(decor?.tiles);
    expect(r.urls).toEqual([
      `${BASE}demonis/modern-terrain/index.json`,
      `${BASE}demonis/modern-terrain/20605/map.json`,
    ]);
  });

  it("returns null for maps out of the index or that the loader would not admit", async () => {
    const r = rig();
    expect(await r.source.decorFor(mapOf(7411))).toBeNull();
    const other = graphics().map((c, i): [number, number] =>
      i === 5 ? [9, 9] : c,
    );
    expect(await r.source.decorFor(mapOf(20605, other))).toBeNull();
    expect(await r.source.decorFor({ ...mapOf(20605), height: 17 })).toBeNull();
    expect(r.libraries).toEqual([]);
  });

  it("without the stage published (404) every map goes with the global library, silently", async () => {
    const r = rig({ noIndex: true });
    expect(await r.source.decorFor(mapOf(20605))).toBeNull();
    expect(r.warnings).toEqual([]);
  });

  it("warns once and falls back when map.json cannot be read", async () => {
    const r = rig({ failMap: true });
    expect(await r.source.decorFor(mapOf(20605))).toBeNull();
    expect(r.warnings).toHaveLength(1);
  });
});

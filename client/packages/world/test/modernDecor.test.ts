/**
 * Mapas modernos de Demonis (sprint 29, T13; README §18) sin GPU: árbol de escena de
 * `MapRenderer` del mapa 20605 con la biblioteca propia del mapa, el primer plano, los soles, la
 * máscara y el encuadre del loader, y las barras de borde de T8 sin soles repetidos.
 */

import type { WorldEdge } from "@dc/game-core";
import { cellToScreen, spriteYOffset } from "@dc/game-core/rules";
import { Container, type Sprite } from "pixi.js";
import { describe, expect, it } from "vitest";

import { boundsFrame, Camera, STAGE_H, STAGE_W } from "../src/camera";
import { Z_MODERN_FOREGROUND, Z_MODERN_SUN } from "../src/layers";
import { MapRenderer } from "../src/map/MapRenderer";
import { modernMaskBounds, withModernDecor } from "../src/map/modern";
import { EdgeOverlay } from "../src/overlays/edges";
import { fakeTiles, loadWorldMap } from "./fixtures";

const decorRaw = import.meta.glob(
  "../../../fixtures/modern-terrain/20605.json",
  { query: "?raw", import: "default", eager: true },
);

interface DecorFixture {
  graphics: [number, number][];
  floors: Record<string, number>;
  suns: number[];
  foreground: number | null;
}

function decor20605(): DecorFixture {
  const text = Object.values(decorRaw)[0];
  if (text === undefined)
    throw new Error("falta fixtures/modern-terrain/20605.json");
  return JSON.parse(String(text)) as DecorFixture;
}

function setup(groundLevels = new Map<number, number>()) {
  const d = decor20605();
  const global = fakeTiles();
  const modern = fakeTiles();
  const map = withModernDecor(
    { ...loadWorldMap(20605), backgroundId: 20605 },
    { groundLevels },
  );
  const r = new MapRenderer(map, modern, {
    animate: false,
    showGrid: false,
    warn: () => {},
    modern: { foregroundObject: d.foreground, suns: d.suns, sunTiles: global },
  });
  return { d, global, modern, map, r };
}

describe("modern map decor (sprint 29, T13)", () => {
  it("modern map draws grounds and objects from its own library, with no background", () => {
    const { r, map, modern, global } = setup();
    expect(map.backgroundId).toBe(0);
    const { ground, object2 } = r.layers();
    expect(ground.children.some((c) => c.label === "background")).toBe(false);
    // Celda 0: suelo 1 y objeto 1000 del banco del mapa (no los de la biblioteca global).
    const g0 = ground.children.find((c) => c.label === "ground:0") as Sprite;
    expect(g0.texture).toBe(modern.texture("ground", 1, 1));
    expect(g0.texture).not.toBe(global.texture("ground", 1, 1));
    const o0 = object2.children.find((c) => c.label === "object2:0") as Sprite;
    expect(o0.texture).toBe(modern.texture("object", 1000, 1));
    const p0 = cellToScreen(0, 15, 7);
    expect([g0.x, g0.y]).toEqual([p0.x, p0.y]);
  });

  it("adds the loader suns (global object 1030) and the foreground above everything", () => {
    const { r, d, global, modern } = setup();
    const { object2 } = r.layers();
    const suns = object2.children.filter((c) =>
      c.label.startsWith("modernSun:"),
    ) as Sprite[];
    expect(suns.map((s) => s.label)).toEqual(
      d.suns.map((c) => `modernSun:${c}`),
    );
    suns.forEach((s, i) => {
      expect(s.texture).toBe(global.texture("object", 1030, 1));
      expect(s.zIndex).toBe(Z_MODERN_SUN + i);
      const p = cellToScreen(d.suns[i] as number, 15, 7);
      expect([s.x, s.y]).toEqual([p.x, p.y]);
    });
    const fg = object2.children.find(
      (c) => c.label === "modernForeground",
    ) as Sprite;
    expect(fg.texture).toBe(modern.texture("object", 0, 1));
    expect([fg.x, fg.y, fg.zIndex]).toEqual([0, 0, Z_MODERN_FOREGROUND]);
    const maxCell = Math.max(
      ...object2.children
        .filter((c) => c.label.startsWith("object2:"))
        .map((c) => c.zIndex),
    );
    expect(Z_MODERN_SUN).toBeGreaterThan(maxCell);
    expect(r.modernSuns()).toEqual(d.suns);
  });

  it("a non-modern map keeps the global library, its background and the usual mask", () => {
    const global = fakeTiles();
    const map = { ...loadWorldMap(20605), backgroundId: 20605 };
    const r = new MapRenderer(map, global, {
      animate: false,
      showGrid: false,
      warn: () => {},
    });
    const { ground, object2 } = r.layers();
    expect(ground.children[0]?.label).toBe("background");
    expect(object2.children.some((c) => c.label.startsWith("modernSun:"))).toBe(
      false,
    );
    expect(r.mask).toEqual({ left: 0, top: 0, right: 742, bottom: 540 });
    expect(r.modernSuns()).toEqual([]);
  });

  it("uses the loader bounds as mask and frames the camera on them", () => {
    const { r, map } = setup();
    const b = modernMaskBounds(map);
    // 15x21 en llano: celdas de x 0..742 e y 0..540.
    expect(b).toEqual({ left: -26.5, top: -80, right: 768.5, bottom: 553.5 });
    expect(r.mask).toEqual(b);
    const f = boundsFrame(b);
    expect(f.zoom).toBeCloseTo(STAGE_H / 633.5, 12);
    expect(f.offsetX + b.left * f.zoom).toBeCloseTo(
      (STAGE_W - 795 * f.zoom) / 2,
      9,
    );
    expect(f.offsetY + b.top * f.zoom).toBeCloseTo(0, 9);
    const cam = new Camera(1484, 864);
    cam.setMaskBounds(b);
    const rect = cam.maskRect();
    expect(rect.height).toBeCloseTo(864, 6);
    expect(rect.y).toBeCloseTo(0, 6);
    expect(rect.x + rect.width / 2).toBeCloseTo(742, 6);
  });

  it("floors move the cell (groundLevel = 7 + floor * 27 / 860)", () => {
    const level = 7 + (330 * 27) / 860;
    const { r, map } = setup(new Map([[0, level]]));
    expect(map.cells[0]?.groundLevel).toBe(level);
    const g0 = r.layers().ground.children.find((c) => c.label === "ground:0");
    const p = cellToScreen(0, 15, level);
    expect([g0?.x, g0?.y]).toEqual([p.x, p.y]);
  });

  it("edge bars keep their strips but never repaint the map suns", () => {
    const { map, d } = setup();
    const edges: WorldEdge[] = [
      { dir: "bottom", cell: 570 },
      { dir: "bottom", cell: 571 },
      { dir: "right", cell: 289 },
      { dir: "top", cell: 7 },
      // borde sin sol del mapa: en un mapa moderno el Flash no dibuja el suyo
      { dir: "left", cell: 232 },
    ];
    const layer = new Container();
    const overlay = new EdgeOverlay(layer, map, undefined, new Set(d.suns));
    overlay.set(edges);
    const drawn = overlay.drawn();
    expect(drawn.map((e) => e.dir)).toEqual(["top", "right", "bottom", "left"]);
    expect(drawn.map((e) => e.suns)).toEqual([[], [], [], []]);
    expect(drawn.map((e) => e.nativeSuns)).toEqual([[7], [289], [570], []]);
    // El sol del mapa recibe el clic de su borde.
    const p = cellToScreen(289, 15, 7);
    const dy = spriteYOffset(map.cells[289] as (typeof map.cells)[number]);
    expect(overlay.hit(p.x, p.y + dy)).toBe("right");
  });
});

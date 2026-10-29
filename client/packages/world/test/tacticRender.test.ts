/**
 * Render del modo táctico en `MapRenderer` (sprint 34, T2; README §20) sin GPU: qué se oculta, qué
 * se pinta y que al salir la escena queda como estaba.
 */

import type { Container, Graphics, Sprite } from "pixi.js";
import { describe, expect, it } from "vitest";

import { object2ZIndex, TACTIC_FALLBACK_COLORS } from "../src/layers";
import { MapRenderer } from "../src/map/MapRenderer";
import { withModernDecor } from "../src/map/modern";
import { tacticCells } from "../src/tactic";
import { fakeTiles, loadWorldMap } from "./fixtures";

const OPTS = { animate: false, showGrid: true, warn: () => {} };

function snapshot(c: Container): Array<[string, boolean]> {
  return c.children.map((ch) => [ch.label, ch.visible]);
}

function tacticScene(r: MapRenderer, colorful = false, subarea = 320) {
  const { cells, backup } = tacticCells(r.map, subarea, colorful);
  return { cells, changed: [...backup.keys()] };
}

describe("tactic render (sprint 34, T2)", () => {
  it("tactic mode hides the decor, paints the tiles and leaving restores the scene", () => {
    const map = loadWorldMap(10000);
    const r = new MapRenderer(map, fakeTiles(), OPTS);
    const layers = r.layers();
    const before = {
      ground: snapshot(layers.ground),
      object1: snapshot(layers.object1),
      object2: snapshot(layers.object2),
    };
    expect(layers.grid.visible).toBe(true);
    const objectBefore = r.objectAt(0, 0);

    const global = fakeTiles();
    const scene = tacticScene(r);
    r.setTactic({ ...scene, tiles: global });

    // Fondo plano al principio de `ground`; el fondo y los suelos originales, ocultos.
    const first = layers.ground.children[0] as Graphics;
    expect(first.label).toBe("tacticBackground");
    expect(
      layers.ground.children
        .filter((c) => c.label !== "tacticBackground")
        .every((c) => !c.visible),
    ).toBe(true);
    // Una baldosa por celda transformada con objeto 1, en la posición de la celda.
    const tiles1 = layers.object1.children.filter((c) =>
      c.label.startsWith("tactic1:"),
    );
    expect(tiles1.length).toBe(scene.changed.length);
    const walkable = (c: Container) => {
      const cell = map.cells[Number(c.label.split(":")[1])];
      return cell?.lineOfSight === 1 && (cell?.movement ?? 0) > 1;
    };
    const t0 = tiles1.find(walkable) as Sprite;
    const id0 = Number(t0.label.split(":")[1]);
    const c0 = scene.cells[id0];
    expect((t0.texture.label ?? "").startsWith("object:1666")).toBe(true);
    expect(t0.texture.label).toBe(`object:${c0?.layerObject1Num}:1`);
    expect(
      layers.object1.children
        .filter((c) => !c.label.startsWith("tactic1:"))
        .every((c) => !c.visible),
    ).toBe(true);
    // Objetos 2 originales ocultos; los tácticos (1030 en triggers), con el `zIndex` de su celda.
    for (const c of layers.object2.children) {
      if (c.label.startsWith("object2:")) expect(c.visible).toBe(false);
      if (c.label.startsWith("tactic2:")) {
        const id = Number(c.label.split(":")[1]);
        expect(c.zIndex).toBe(object2ZIndex(id));
      }
    }
    expect(layers.grid.visible).toBe(false);
    expect(r.objectAt(0, 0)).toBeNull();
    const drawn = r.tacticDrawn();
    expect(drawn?.cells).toBe(scene.changed.length);
    expect(drawn?.fallback).toBe(0);
    expect(drawn?.ids).toContain(16661);
    expect(drawn?.ids).toContain(16663);

    r.setTactic(null);
    expect(snapshot(layers.ground)).toEqual(before.ground);
    expect(snapshot(layers.object1)).toEqual(before.object1);
    expect(snapshot(layers.object2)).toEqual(before.object2);
    expect(layers.grid.visible).toBe(true);
    expect(r.objectAt(0, 0)).toEqual(objectBefore);
    expect(r.tacticDrawn()).toBeNull();
  });

  it("a tile missing from tiles.json falls back to a flat color", () => {
    const map = loadWorldMap(10000);
    const r = new MapRenderer(map, fakeTiles(), OPTS);
    // Subárea 320 con color: 13201 y 13203 faltan, 20320 también.
    const global = fakeTiles(
      {},
      { missing: { object: [13201, 13203, 20320] } },
    );
    const scene = tacticScene(r, true);
    r.setTactic({ ...scene, tiles: global });
    const drawn = r.tacticDrawn();
    expect(drawn?.fallback).toBeGreaterThan(200);
    const flat = r.layers().object1.children.find((c) => {
      const cell = map.cells[Number(c.label.split(":")[1])];
      return (
        c.label.startsWith("tactic1:") &&
        cell?.lineOfSight === 1 &&
        (cell?.movement ?? 0) > 1
      );
    }) as Graphics;
    expect(flat.constructor.name).toBe("Graphics");
    const fills = flat.context.instructions.map(
      (i) => (i.data as { style?: { color?: number } }).style?.color,
    );
    expect(
      fills.some(
        (c) =>
          c === TACTIC_FALLBACK_COLORS[1] || c === TACTIC_FALLBACK_COLORS[3],
      ),
    ).toBe(true);
    // No se pidieron texturas que no existen.
    expect(global.warnings).toEqual([]);
  });

  it("tactic mode hides the modern foreground and suns", () => {
    const map = withModernDecor(
      { ...loadWorldMap(20605), backgroundId: 20605 },
      { groundLevels: new Map() },
    );
    const global = fakeTiles();
    const r = new MapRenderer(map, fakeTiles(), {
      ...OPTS,
      modern: { foregroundObject: 0, suns: [100, 200], sunTiles: global },
    });
    const modern = () =>
      r
        .layers()
        .object2.children.filter(
          (c) =>
            c.label === "modernForeground" || c.label.startsWith("modernSun:"),
        );
    expect(modern().length).toBe(3);
    r.setTactic({ ...tacticScene(r), tiles: global });
    expect(modern().every((c) => !c.visible)).toBe(true);
    r.setTactic(null);
    expect(modern().every((c) => c.visible)).toBe(true);
  });
});

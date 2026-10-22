/**
 * Marcas de celdas de la pelea sin WebGL (sprint 18, T4): `Highlights` sobre contenedores de Pixi
 * con un mapa real de `fixtures/maps/`.
 */

import { Container } from "pixi.js";
import { describe, expect, it } from "vitest";

import { HIGHLIGHT_STYLES } from "../../src/fight/constants";
import {
  Highlights,
  selectionInObject2,
  Z_SELECTION_OBJECT2,
} from "../../src/fight/Highlights";
import type { CellHighlight } from "../../src/types";
import { loadWorldMap } from "../fixtures";

function containers() {
  return {
    zone: new Container(),
    select: new Container(),
    pointer: new Container(),
    object2: new Container(),
  };
}

function mark(
  key: keyof typeof HIGHLIGHT_STYLES,
  cells: number[],
): CellHighlight {
  return { key, cells, ...HIGHLIGHT_STYLES[key] };
}

describe("Highlights (sprint 18, T4)", () => {
  it("Highlights: replaces by key", () => {
    const map = loadWorldMap(10000);
    const plain = map.cells
      .map((c, id) => ({ c, id }))
      .filter(({ c }) => c.active === 1 && !selectionInObject2(c))
      .map(({ id }) => id);
    const [a, b, c, d] = plain as [number, number, number, number];
    const layers = containers();
    const h = new Highlights(layers, map);

    h.set([mark("move.reach", [a, b]), mark("spell.zone", [c])]);
    const reach = h.graphicsOf("move.reach");
    expect(reach?.parent).toBe(layers.zone);
    expect(h.graphicsOf("spell.zone")?.parent).toBe(layers.pointer);
    expect(h.drawn().map((x) => [x.key, x.cells])).toEqual([
      ["move.reach", [a, b]],
      ["spell.zone", [c]],
    ]);

    // Misma `key`: el mismo `Graphics` redibujado (sin parpadeo); la otra `key` sigue igual.
    h.set([mark("move.reach", [d])]);
    expect(h.graphicsOf("move.reach")).toBe(reach);
    expect(layers.zone.children).toHaveLength(1);
    expect(h.drawn().map((x) => [x.key, x.cells])).toEqual([
      ["move.reach", [d]],
      ["spell.zone", [c]],
    ]);

    // Celdas inactivas o inexistentes no se pintan.
    const inactive = map.cells.findIndex((x) => x.active === 0);
    h.set([mark("move.path", [inactive, 99999, a])]);
    expect(h.drawn().find((x) => x.key === "move.path")?.cells).toEqual([a]);

    // `cells: []` borra solo su `key`.
    h.set([mark("move.reach", [])]);
    expect(h.graphicsOf("move.reach")).toBeUndefined();
    expect(layers.zone.children).toHaveLength(0);
    expect(h.drawn().map((x) => x.key)).toEqual(["spell.zone", "move.path"]);

    h.clear();
    expect(h.drawn()).toEqual([]);
    expect(layers.pointer.children).toHaveLength(0);
    expect(layers.select.children).toHaveLength(0);
  });

  it("Highlights: object cells go to object2", () => {
    // Mapa 7411: tiene objetos de capa 2 sobre celdas caminables.
    const map = loadWorldMap(7411);
    const covered = map.cells.findIndex(
      (c) => c.active === 1 && c.layerObject2Num > 0 && c.movement > 1,
    );
    const plain = map.cells.findIndex(
      (c) => c.active === 1 && c.layerObject2Num === 0,
    );
    expect(covered).toBeGreaterThanOrEqual(0);
    expect(plain).toBeGreaterThanOrEqual(0);
    // Un objeto que no se pisa (`movement <= 1`) no lleva la selección encima.
    const blocked = map.cells.findIndex(
      (c) => c.active === 1 && c.layerObject2Num > 0 && c.movement <= 1,
    );

    const layers = containers();
    const h = new Highlights(layers, map);
    const cells = blocked >= 0 ? [plain, covered, blocked] : [plain, covered];
    h.set([mark("placement.team0", cells)]);
    const drawn = h.drawn()[0];
    expect(drawn?.object2Cells).toEqual([covered]);
    expect(drawn?.cells).toEqual(blocked >= 0 ? [plain, blocked] : [plain]);
    expect(layers.select.children).toHaveLength(1);
    expect(layers.object2.children).toHaveLength(1);
    const g = layers.object2.children[0];
    expect(g?.zIndex).toBe(covered * 100 + Z_SELECTION_OBJECT2);

    // Se reutiliza el de `object2` mientras la celda siga; se quita al salir.
    h.set([mark("placement.team0", [covered])]);
    expect(layers.object2.children[0]).toBe(g);
    h.set([mark("placement.team0", [plain])]);
    expect(layers.object2.children).toHaveLength(0);
  });
});

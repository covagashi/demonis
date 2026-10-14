import { describe, expect, it } from "vitest";

import {
  type CellPolygon,
  cellPolygon,
  cellToScreen,
  type PickMap,
  pickCell,
} from "../../src/rules";
import { cellsOf, loadMapFixture } from "./mapFixtures";

function mapOf(id: number): PickMap {
  return { width: loadMapFixture(id).width, cells: cellsOf(id) };
}

/**
 * Referencia independiente de `pickCell`: rombo convexo con producto vectorial (la
 * implementación usa par-impar). Un punto sobre el borde cuenta como dentro.
 */
function containsConvex(poly: CellPolygon, x: number, y: number): boolean {
  let pos = false;
  let neg = false;
  for (let i = 0; i < 4; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % 4];
    if (a === undefined || b === undefined) throw new Error("rombo incompleto");
    const cross = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
    if (cross > 0) pos = true;
    if (cross < 0) neg = true;
  }
  return !(pos && neg);
}

function bruteForce(map: PickMap, x: number, y: number): number | null {
  for (let id = map.cells.length - 1; id >= 0; id--) {
    if (map.cells[id]?.active !== 1) continue;
    if (containsConvex(cellPolygon(map, id), x, y)) return id;
  }
  return null;
}

describe("picking (sprint 12, T3)", () => {
  it("cellPolygon: flat and slope 10 cases", () => {
    const m10000 = mapOf(10000);
    expect(cellPolygon(m10000, 250)).toEqual([
      { x: 159, y: 229.5 },
      { x: 185.5, y: 216 },
      { x: 212, y: 229.5 },
      { x: 185.5, y: 243 },
    ]);

    const m4 = mapOf(4);
    const c407 = m4.cells[407];
    expect(c407?.groundLevel).toBe(8);
    expect(c407?.groundSlope).toBe(10);
    expect(cellToScreen(407, m4.width, 8)).toEqual({ x: 53, y: 358 });
    expect(cellPolygon(m4, 407)).toEqual([
      { x: 26.5, y: 338 },
      { x: 53, y: 344.5 },
      { x: 79.5, y: 358 },
      { x: 53, y: 351.5 },
    ]);

    // Pendiente fuera de 1..15: usa la 1.
    const odd: PickMap = {
      width: 15,
      cells: [
        { active: 1, groundLevel: 7, groundSlope: 0 },
        { active: 1, groundLevel: 7, groundSlope: 16 },
        { active: 1, groundLevel: 7, groundSlope: 1 },
      ],
    };
    const flatAt = (id: number) => {
      const b = cellToScreen(id, 15);
      return [
        { x: b.x - 26.5, y: b.y },
        { x: b.x, y: b.y - 13.5 },
        { x: b.x + 26.5, y: b.y },
        { x: b.x, y: b.y + 13.5 },
      ];
    };
    for (const id of [0, 1, 2]) {
      expect(cellPolygon(odd, id)).toEqual(flatAt(id));
    }

    // No mira `active` y valida el id.
    const inactive: PickMap = {
      width: 15,
      cells: [{ active: 0, groundLevel: 7, groundSlope: 1 }],
    };
    expect(cellPolygon(inactive, 0)).toEqual(flatAt(0));
    expect(() => cellPolygon(inactive, -1)).toThrow(RangeError);
    expect(() => cellPolygon(inactive, 1)).toThrow(RangeError);
  });

  it("pickCell: every active center of map 10000", () => {
    const map = mapOf(10000);
    let actives = 0;
    for (let id = 0; id < map.cells.length; id++) {
      const cell = map.cells[id];
      if (cell === undefined || cell.active !== 1) continue;
      actives++;
      const c = cellToScreen(id, map.width, cell.groundLevel);
      expect(pickCell(map, c.x, c.y)).toBe(id);
    }
    expect(actives).toBe(479);
    expect(pickCell(map, 185.5, 229.5)).toBe(250);
  });

  it("pickCell: outside returns null", () => {
    const map = mapOf(10000);
    expect(pickCell(map, -30, -30)).toBeNull();
    expect(pickCell(map, 5000, 5000)).toBeNull();
  });

  it("pickCell: inactive cells never picked", () => {
    const map = mapOf(4);
    const inactive = map.cells
      .map((c, id) => ({ c, id }))
      .filter(({ c }) => c.active !== 1);
    expect(inactive).toHaveLength(220);
    for (const { c, id } of inactive) {
      const p = cellToScreen(id, map.width, c.groundLevel);
      expect(pickCell(map, p.x, p.y)).not.toBe(id);
    }
    // Barrido de puntos: nunca sale una celda inactiva.
    for (let y = -20; y < 440; y += 7.25) {
      for (let x = -30; x < 800; x += 9.5) {
        const hit = pickCell(map, x, y);
        if (hit !== null) expect(map.cells[hit]?.active).toBe(1);
      }
    }
  });

  it("pickCell: respects ground level", () => {
    const map = mapOf(6);
    const c197 = map.cells[197];
    expect(c197?.active).toBe(1);
    expect(c197?.groundLevel).toBe(8);
    expect(pickCell(map, 450.5, 155.5)).toBe(197);
    expect(pickCell(map, 450.5, 175.5)).not.toBe(197);
  });

  it("pickCell: border counts as inside and the higher id wins", () => {
    const map = mapOf(10000);
    // Vértices y aristas compartidos por varias celdas planas del 10000.
    const shared = [
      [212, 229.5],
      [185.5, 216],
      [198.75, 222.75],
    ] as const;
    for (const [x, y] of shared) {
      const expected = bruteForce(map, x, y);
      expect(expected).not.toBeNull();
      expect(pickCell(map, x, y)).toBe(expected);
    }
    expect(pickCell(map, 212, 229.5)).toBeGreaterThanOrEqual(251);
  });
});

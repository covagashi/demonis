import { describe, expect, it } from "vitest";

import {
  CELL_COORD,
  cellCountFor,
  cellToScreen,
  cellToXY,
  directionBetween,
  directionDeltas,
  directionFromPixels,
  distance,
  neighbor,
  opposite,
  rootY,
  spriteYOffset,
  to4,
  xyToCell,
} from "../../src/rules";
import { cellsOf } from "./mapFixtures";

const W = 15;
const COUNT = 479;

describe("grid", () => {
  it("cellToScreen: table", () => {
    const table: [number, number, number][] = [
      [0, 0, 0],
      [1, 53, 0],
      [14, 742, 0],
      [15, 26.5, 13.5],
      [28, 715.5, 13.5],
      [29, 0, 27],
      [43, 742, 27],
      [232, 0, 216],
      [250, 185.5, 229.5],
      [264, 159, 243],
      [265, 212, 243],
      [280, 238.5, 256.5],
      [314, 503.5, 283.5],
      [478, 742, 432],
    ];
    for (const [id, x, y] of table) {
      expect(cellToScreen(id, W, 7), `celda ${id}`).toEqual({ x, y });
    }
    // Mapa 6, celda 197, nivel 8; mapa 4, celda 407, nivel 8.
    expect(cellToScreen(197, W, 8)).toEqual({ x: 450.5, y: 155.5 });
    expect(cellToScreen(407, W, 8)).toEqual({ x: 53, y: 358 });
    // El nivel por defecto es 7 (sin desplazamiento).
    expect(cellToScreen(250, W)).toEqual({ x: 185.5, y: 229.5 });
  });

  it("cellToXY: table", () => {
    const table: [number, number, number][] = [
      [0, 0, 0],
      [1, 1, -1],
      [14, 14, -14],
      [15, 1, 0],
      [28, 14, -13],
      [29, 1, 1],
      [43, 15, -13],
      [232, 8, 8],
      [250, 12, 5],
      [264, 12, 6],
      [265, 13, 5],
      [280, 14, 5],
      [314, 20, 1],
      [478, 30, 2],
    ];
    for (const [id, x, y] of table) {
      expect(cellToXY(id, W), `celda ${id}`).toEqual({ x, y });
    }
  });

  it("distance: table", () => {
    expect(distance(250, 232, W)).toBe(7);
    expect(distance(0, 478, W)).toBe(32);
    expect(distance(14, 464, W)).toBe(32);
    expect(distance(250, 250, W)).toBe(0);
    expect(distance(250, 232, W)).toBe(distance(232, 250, W));
  });

  it("neighbor: border filter table", () => {
    const table: [number, number, number | null][] = [
      [14, 0, null], // salto de borde
      [28, 1, 43],
      [0, 5, null], // negativo
      [29, 3, null], // borde
      [250, 0, 251],
      [250, 7, 236],
      [15, 4, null],
      [28, 0, null],
      [464, 2, null],
      [465, 1, null],
    ];
    for (const [id, dir, want] of table) {
      expect(neighbor(id, dir, W, COUNT), `neighbor(${id},${dir})`).toBe(want);
    }
  });

  it("neighbor: without cellCount does not detect ids above the map", () => {
    expect(neighbor(464, 2, W)).toBe(493);
    expect(neighbor(464, 2, W, COUNT)).toBeNull();
  });

  it("xyToCell roundtrip 479 cells", () => {
    for (let id = 0; id < COUNT; id++) {
      const { x, y } = cellToXY(id, W);
      expect(xyToCell(x, y, W)).toBe(id);
    }
    // Coordenadas negativas: x*w + y*(w-1) (PathFinding.java:2631-2634).
    expect(xyToCell(1, -1, W)).toBe(1);
    expect(xyToCell(14, -14, W)).toBe(14);
    expect(xyToCell(0, -1, W)).toBe(-14);
  });

  it("cellToXY/xyToCell roundtrip for the other widths", () => {
    for (const w of [8, 9, 12, 15, 16]) {
      for (let id = 0; id < 400; id++) {
        const { x, y } = cellToXY(id, w);
        expect(xyToCell(x, y, w)).toBe(id);
      }
    }
  });

  it("neighbor/direction consistency", () => {
    for (let id = 0; id < COUNT; id++) {
      for (let dir = 0; dir < 8; dir++) {
        const n = neighbor(id, dir, W, COUNT);
        if (n === null) continue;
        expect(directionBetween(id, n, W), `${id} dir ${dir}`).toBe(dir);
        expect(distance(id, n, W), `${id} dir ${dir}`).toBe(
          dir % 2 === 1 ? 1 : 2,
        );
      }
    }
  });

  it("directionDeltas: the eight deltas for w = 15", () => {
    expect(directionDeltas(15)).toEqual([1, 15, 29, 14, -1, -15, -29, -14]);
    expect(directionDeltas(8)).toEqual([1, 8, 15, 7, -1, -8, -15, -7]);
  });

  it("directionBetween: aligned and non aligned cells", () => {
    expect(directionBetween(250, 251, W)).toBe(0);
    expect(directionBetween(250, 265, W)).toBe(1);
    expect(directionBetween(250, 235, W)).toBe(5);
    // Sin delta exacto: por coordenadas lógicas (dx == 0 ? dy > 0 ? 3 : 7 : dx > 0 ? 1 : 5).
    expect(directionBetween(250, 250 + 14 * 3, W)).toBe(3); // dx 0, dy +3
    expect(directionBetween(250, 250 - 14 * 3, W)).toBe(7); // dx 0, dy -3
    expect(directionBetween(250, 250 + 15 * 3, W)).toBe(1); // dx +3
    expect(directionBetween(250, 250 - 15 * 3, W)).toBe(5); // dx -3
  });

  it("directionFromPixels: 8 sectors", () => {
    const v: [number, number, number][] = [
      [1, 0, 0],
      [1, 1, 1],
      [0, 1, 2],
      [-1, 1, 3],
      [-1, 0, 4],
      [-1, -1, 5],
      [0, -1, 6],
      [1, -1, 7],
    ];
    for (const [dx, dy, dir] of v) {
      expect(directionFromPixels(0, 0, dx, dy, true), `(${dx},${dy})`).toBe(
        dir,
      );
    }
    // Límites de sector: [-pi/8, pi/8) -> 0, [pi/8, pi/3) -> 1.
    const a = Math.PI / 8;
    expect(
      directionFromPixels(0, 0, Math.cos(a + 0.01), Math.sin(a + 0.01), true),
    ).toBe(1);
    expect(
      directionFromPixels(0, 0, Math.cos(a - 0.01), Math.sin(a - 0.01), true),
    ).toBe(0);
    expect(
      directionFromPixels(0, 0, Math.cos(-a + 0.01), Math.sin(-a + 0.01), true),
    ).toBe(0);
    expect(
      directionFromPixels(0, 0, Math.cos(-a - 0.01), Math.sin(-a - 0.01), true),
    ).toBe(7);
    // Se mide desde el primer punto.
    expect(directionFromPixels(10, 10, 11, 10, true)).toBe(0);
  });

  it("directionFromPixels: 4 quadrants", () => {
    expect(directionFromPixels(0, 0, 1, 1, false)).toBe(1);
    expect(directionFromPixels(0, 0, -1, 1, false)).toBe(3);
    expect(directionFromPixels(0, 0, -1, -1, false)).toBe(5);
    expect(directionFromPixels(0, 0, 1, -1, false)).toBe(7);
    // x >= 0 y y >= 0 (el cero va al cuadrante positivo).
    expect(directionFromPixels(0, 0, 0, 0, false)).toBe(1);
    expect(directionFromPixels(0, 0, 5, 0, false)).toBe(1);
    expect(directionFromPixels(0, 0, 0, -5, false)).toBe(7);
  });

  it("opposite and to4", () => {
    expect(Array.from({ length: 8 }, (_, d) => opposite(d))).toEqual([
      4, 5, 6, 7, 0, 1, 2, 3,
    ]);
    expect(Array.from({ length: 8 }, (_, d) => to4(d))).toEqual([
      1, 1, 3, 3, 5, 5, 7, 7,
    ]);
  });

  it("spriteYOffset: slope 10 gives -10", () => {
    const cell = cellsOf(4)[407];
    expect(cell?.groundSlope).toBe(10);
    expect(spriteYOffset(cell as NonNullable<typeof cell>)).toBe(-10);
    const flat = cellsOf(10000)[250];
    expect(spriteYOffset(flat as NonNullable<typeof flat>)).toBe(0);
    expect(Object.is(spriteYOffset({ height: 0 }), 0)).toBe(true);
    // La parte fraccionaria de la altura: -7 + 0.5 = -6.5 -> -10.
    expect(spriteYOffset({ height: -6.5 })).toBe(-10);
    expect(spriteYOffset({ height: 1.5 })).toBe(-10);
  });

  it("rootY: flat y regardless of the level", () => {
    for (const level of [0, 5, 7, 8, 9, 15]) {
      expect(rootY(407, W, level)).toBe(cellToScreen(407, W, 7).y);
    }
    // Celda 407 (fila 14, y plana 378): a nivel 8 se dibuja en y = 358 y rootY vuelve a 378.
    expect(rootY(407, W, 8)).toBe(378);
  });

  it("CELL_COORD has 16 entries and slope 1 is flat", () => {
    expect(CELL_COORD).toHaveLength(16);
    expect(CELL_COORD[0]).toEqual([]);
    expect(CELL_COORD[1]).toEqual([
      [-26.5, 0],
      [0, -13.5],
      [26.5, 0],
      [0, 13.5],
    ]);
    for (let s = 1; s <= 15; s++) expect(CELL_COORD[s]).toHaveLength(4);
    expect(CELL_COORD[15]).toEqual([
      [-26.5, 0],
      [0, -33.5],
      [26.5, -20],
      [0, -6.5],
    ]);
  });

  it("cellCountFor: matches the 479 grid", () => {
    expect(cellCountFor(15, 17)).toBe(COUNT);
  });
});

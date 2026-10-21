import { describe, expect, it } from "vitest";

import {
  type CellData,
  CLICK_MIN_DELAY,
  decodeCell,
  dirAt,
  findPath,
  logicalCellAt,
  type MoveTimeline,
  movementTimeline,
  type PathMap,
  positionAt,
  RUN_LIMIT_CHARACTER,
  RUN_LIMIT_OTHER,
  selectMoveMode,
} from "../../src/rules";
import { cellsOf } from "./mapFixtures";

const W = 15;
const TOL = 0.01;

function map10000(): PathMap {
  return { width: W, cellCount: 479, cells: cellsOf(10000) };
}

/** Misma construcción que `makeTestMap` de pathfinding.test.ts (no se importa para no repetir sus tests). */
const BASE_CELL = decodeCell("HhGaeaaaaa");
function makeTestMap(
  w: number,
  h: number,
  overrides: Readonly<Record<number, Partial<CellData>>> = {},
): PathMap {
  const count = w * h + (w - 1) * (h - 1);
  const cells: CellData[] = [];
  for (let i = 0; i < count; i++) cells.push({ ...BASE_CELL, ...overrides[i] });
  return { width: w, cellCount: count, cells };
}

function durations(tl: MoveTimeline): number[] {
  return tl.steps.map((s) => s.endMs - s.startMs);
}

function expectClose(got: readonly number[], want: readonly number[]) {
  expect(got).toHaveLength(want.length);
  got.forEach((g, i) => {
    expect(Math.abs(g - (want[i] as number))).toBeLessThanOrEqual(TOL);
  });
}

const WALK = { mode: "walk", mounted: false } as const;

describe("movement", () => {
  it("movement: timeline table map 10000", () => {
    const m = map10000();
    const rows: {
      cells: number[];
      mode: "walk" | "run";
      mounted?: boolean;
      steps: number[];
      total: number;
    }[] = [
      {
        cells: [28, 57, 86, 100],
        mode: "run",
        steps: [180, 180, 198.27],
        total: 558.27,
      },
      {
        cells: [400, 414, 428, 457],
        mode: "run",
        steps: [198.27, 198.27, 180],
        total: 576.54,
      },
      {
        cells: [400, 414, 428],
        mode: "walk",
        steps: [495.67, 495.67],
        total: 991.34,
      },
      {
        cells: [400, 414, 428, 457],
        mode: "walk",
        steps: [495.67, 495.67, 450],
        total: 1441.34,
      },
      { cells: [400, 401], mode: "walk", steps: [757.14], total: 757.14 },
      {
        cells: [400, 414, 428, 457],
        mode: "run",
        mounted: true,
        steps: [148.7, 148.7, 135],
        total: 432.41,
      },
      { cells: [400], mode: "walk", steps: [], total: 0 },
    ];
    for (const r of rows) {
      const tl = movementTimeline(m, r.cells, {
        mode: r.mode,
        mounted: r.mounted ?? false,
      });
      expectClose(durations(tl), r.steps);
      // La tabla del sprint suma pasos ya redondeados a 2 decimales: el total admite 0.005 por paso.
      expect(Math.abs(tl.totalMs - r.total)).toBeLessThanOrEqual(
        TOL + 0.005 * r.steps.length,
      );
    }
    // El modo de cada fila sale de selectMoveMode.
    expect(selectMoveMode(4, "player", false)).toBe("run");
    expect(selectMoveMode(3, "player", false)).toBe("walk");
    expect(selectMoveMode(4, "monsterGroup", false)).toBe("walk");
  });

  it("movement: level change adjusts speed", () => {
    // Paso diagonal 0 -> 15 de nivel 7 a nivel 8, andando.
    const m = makeTestMap(W, 17, { 15: { groundLevel: 8 } });
    const tl = movementTimeline(m, [0, 15], WALK);
    const s = tl.steps[0];
    expect(s?.to.x).toBeCloseTo(26.5, 6);
    expect(s?.to.y).toBeCloseTo(13.5 - 20, 6);
    expect(Math.hypot(26.5, 13.5 - 20)).toBeCloseTo(27.2856, 3);
    expect(Math.abs(tl.totalMs - 545.71)).toBeLessThanOrEqual(TOL);
    // Bajar de nivel suma 0.01: 0.07 en vez de 0.06.
    const down = makeTestMap(W, 17, { 15: { groundLevel: 6 } });
    const tlDown = movementTimeline(down, [0, 15], WALK);
    const dist = Math.hypot(26.5, 13.5 + 20);
    expect(Math.abs(tlDown.totalMs - dist / 0.07)).toBeLessThanOrEqual(TOL);
  });

  it("movement: slope adds half level and adjusts speed", () => {
    // Plano a groundSlope 2 del mismo nivel: destino (26.5, 3.5), velocidad 0.05.
    const m = makeTestMap(W, 17, { 15: { groundSlope: 2 } });
    const tl = movementTimeline(m, [0, 15], WALK);
    const s = tl.steps[0];
    expect(s?.to.x).toBeCloseTo(26.5, 6);
    expect(s?.to.y).toBeCloseTo(3.5, 6);
    expect(Math.hypot(26.5, 3.5)).toBeCloseTo(26.7302, 3);
    expect(Math.abs(tl.totalMs - 534.6)).toBeLessThanOrEqual(TOL);
    // Origen plano, destino plano: sin ajuste (0.06).
    const flat = makeTestMap(W, 17);
    const f = movementTimeline(flat, [0, 15], WALK);
    expect(
      Math.abs(f.totalMs - Math.hypot(26.5, 13.5) / 0.06),
    ).toBeLessThanOrEqual(TOL);
    // Origen en pendiente, destino plano: suma 0.01 (0.07).
    const up = makeTestMap(W, 17, { 0: { groundSlope: 2 } });
    const u = movementTimeline(up, [0, 15], WALK);
    expect(u.steps[0]?.from.y).toBeCloseTo(-10, 6);
    expect(
      Math.abs(u.totalMs - Math.hypot(26.5, 13.5 + 10) / 0.07),
    ).toBeLessThanOrEqual(TOL);
  });

  it("movement: run limit 3 for players 6 for others", () => {
    expect(RUN_LIMIT_CHARACTER).toBe(3);
    expect(RUN_LIMIT_OTHER).toBe(6);
    expect(selectMoveMode(3, "player", false)).toBe("walk");
    expect(selectMoveMode(4, "player", false)).toBe("run");
    expect(selectMoveMode(4, "mutant", false)).toBe("run");
    expect(selectMoveMode(4, "fighterPlayer", false)).toBe("run");
    expect(selectMoveMode(6, "npc", false)).toBe("walk");
    expect(selectMoveMode(7, "npc", false)).toBe("run");
    expect(selectMoveMode(6, "monsterGroup", false)).toBe("walk");
    expect(selectMoveMode(7, "parkMount", false)).toBe("run");
    // En pelea el límite es 3 para todos.
    expect(selectMoveMode(4, "fighterMonster", true)).toBe("run");
    expect(selectMoveMode(3, "fighterMonster", true)).toBe("walk");
    // forced gana.
    expect(selectMoveMode(10, "player", false, "slide")).toBe("slide");
    expect(selectMoveMode(1, "npc", false, "run")).toBe("run");
    expect(CLICK_MIN_DELAY).toBe(800);
  });

  it("movement: mounted speed only when running", () => {
    const m = map10000();
    const cells = [400, 414, 428, 457];
    const walk = movementTimeline(m, cells, { mode: "walk", mounted: true });
    const walkNo = movementTimeline(m, cells, WALK);
    expect(walk.totalMs).toBeCloseTo(walkNo.totalMs, 6);
    const slide = movementTimeline(m, cells, { mode: "slide", mounted: true });
    const slideNo = movementTimeline(m, cells, {
      mode: "slide",
      mounted: false,
    });
    expect(slide.totalMs).toBeCloseTo(slideNo.totalMs, 6);
    const run = movementTimeline(m, cells, { mode: "run", mounted: true });
    expect(Math.abs(run.totalMs - 432.41)).toBeLessThanOrEqual(TOL);
  });

  it("movement: zero step path has zero duration", () => {
    const m = map10000();
    const tl = movementTimeline(m, [400], WALK);
    expect(tl.steps).toEqual([]);
    expect(tl.totalMs).toBe(0);
    expect(logicalCellAt([400], tl, 100)).toBe(400);
    const empty = movementTimeline(m, [], WALK);
    expect(empty.totalMs).toBe(0);
    // Pasos entre la misma celda duran 0.
    const same = movementTimeline(m, [400, 400], WALK);
    expect(same.totalMs).toBe(0);
  });

  it("movement: logical cell switches at step start", () => {
    const m = map10000();
    const path = findPath(m, 100, 400, { fight: false, diagonals: true });
    expect(path).not.toBeNull();
    const cells = [100, ...(path as number[])];
    expect(cells).toHaveLength(16);
    const tl = movementTimeline(m, cells, { mode: "run", mounted: false });
    expect(Math.abs((tl.steps[1]?.startMs ?? 0) - 198.27)).toBeLessThanOrEqual(
      TOL,
    );
    expect(Math.abs((tl.steps[2]?.startMs ?? 0) - 396.54)).toBeLessThanOrEqual(
      TOL,
    );
    expect(Math.abs((tl.steps[3]?.startMs ?? 0) - 594.81)).toBeLessThanOrEqual(
      TOL,
    );
    expect(cells.slice(1, 5)).toEqual([114, 128, 142, 156]);
    expect(logicalCellAt(cells, tl, 0)).toBe(114);
    expect(logicalCellAt(cells, tl, 198)).toBe(114);
    expect(logicalCellAt(cells, tl, 198.28)).toBe(128);
    expect(logicalCellAt(cells, tl, 600)).toBe(156);
    expect(logicalCellAt(cells, tl, tl.totalMs + 5000)).toBe(400);
  });

  it("movement: depth switch start or end", () => {
    const m = map10000();
    const up = movementTimeline(m, [400, 414, 428], WALK);
    expect(up.steps.map((s) => s.depthAt)).toEqual(["start", "start"]);
    const down = movementTimeline(m, [428, 414, 400], WALK);
    expect(down.steps.map((s) => s.depthAt)).toEqual(["end", "end"]);
    const mixed = movementTimeline(m, [400, 414, 400], WALK);
    expect(mixed.steps.map((s) => s.depthAt)).toEqual(["start", "end"]);
  });

  it("movement: positionAt clamps", () => {
    const m = map10000();
    const tl = movementTimeline(m, [400, 414, 428, 457], {
      mode: "run",
      mounted: false,
    });
    const first = tl.steps[0];
    const last = tl.steps[tl.steps.length - 1];
    expect(positionAt(tl, -50)).toEqual(first?.from);
    expect(positionAt(tl, tl.totalMs + 50)).toEqual(last?.to);
    expect(dirAt(tl, -50)).toBe(first?.dir);
    expect(dirAt(tl, tl.totalMs + 50)).toBe(last?.dir);
    // Mitad del primer paso: punto medio.
    const mid = positionAt(tl, (first?.endMs ?? 0) / 2);
    expect(mid.x).toBeCloseTo(
      ((first?.from.x ?? 0) + (first?.to.x ?? 0)) / 2,
      6,
    );
    expect(mid.y).toBeCloseTo(
      ((first?.from.y ?? 0) + (first?.to.y ?? 0)) / 2,
      6,
    );
    // Con `from` explícito el primer paso parte de ahí.
    const tl2 = movementTimeline(m, [400, 414], {
      mode: "walk",
      mounted: false,
      from: { x: 1, y: 2 },
    });
    expect(tl2.steps[0]?.from).toEqual({ x: 1, y: 2 });
    // Sin pasos: dirección 0 y posición estable.
    const none = movementTimeline(m, [400], WALK);
    expect(dirAt(none, 10)).toBe(0);
    expect(positionAt(none, 10)).toEqual(positionAt(none, 0));
  });
});

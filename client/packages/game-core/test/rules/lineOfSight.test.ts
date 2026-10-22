import { describe, expect, it } from "vitest";

import {
  type CellData,
  decodeCell,
  lineOfSight,
  lineOfSightTrace,
  type PathMap,
} from "../../src/rules";
import { cellsOf } from "./mapFixtures";

const rawJson = import.meta.glob("../../../../fixtures/rules/los-10000.json", {
  query: "?raw",
  import: "default",
  eager: true,
});

function map10000(): PathMap {
  return { width: 15, cellCount: 479, cells: cellsOf(10000) };
}

const BASE_CELL = decodeCell("HhGaeaaaaa");

/** Celda sintética: `height = (slope == 1 ? 0 : 0.5) + level - 7`, como `decodeCell`. */
function cell(level: number, slope: number): Partial<CellData> {
  return {
    groundLevel: level,
    groundSlope: slope,
    height: (slope === 1 ? 0 : 0.5) + (level - 7),
  };
}

/** Mapa sintético 15x17, todo `level 7`, `slope 1`, `lineOfSight 1`, `movement 4`. */
function makeTestMap(
  overrides: Readonly<Record<number, Partial<CellData>>> = {},
): PathMap {
  const count = 15 * 17 + 14 * 16;
  const cells: CellData[] = [];
  for (let i = 0; i < count; i++) cells.push({ ...BASE_CELL, ...overrides[i] });
  return { width: 15, cellCount: count, cells };
}

interface Row {
  name: string;
  from: number;
  to: number;
  occupied: number[];
  visible: boolean;
  blockedAt: number | null;
  visited: number[];
}

describe("lineOfSight", () => {
  it("lineOfSight: map 10000 table", () => {
    const m = map10000();
    const full = [270, 284, 298, 312, 326, 340, 354, 354];
    const rows: Row[] = [
      {
        name: "229",
        from: 270,
        to: 229,
        occupied: [270],
        visible: false,
        blockedAt: 257,
        visited: [270, 256, 242, 257],
      },
      {
        name: "288",
        from: 270,
        to: 288,
        occupied: [270],
        visible: false,
        blockedAt: 285,
        visited: [270, 285],
      },
      {
        name: "371",
        from: 270,
        to: 371,
        occupied: [270],
        visible: false,
        blockedAt: 357,
        visited: [270, 284, 299, 313, 328, 342, 357],
      },
      {
        name: "375",
        from: 270,
        to: 375,
        occupied: [270],
        visible: false,
        blockedAt: 285,
        visited: [270, 285],
      },
      {
        name: "272",
        from: 270,
        to: 272,
        occupied: [270],
        visible: false,
        blockedAt: 271,
        visited: [270, 271],
      },
      {
        name: "300 sin LdV",
        from: 270,
        to: 300,
        occupied: [270],
        visible: false,
        blockedAt: 285,
        visited: [270, 285],
      },
      {
        name: "240",
        from: 270,
        to: 240,
        occupied: [270],
        visible: true,
        blockedAt: null,
        visited: [270, 255, 240, 240],
      },
      {
        name: "326 misma x",
        from: 270,
        to: 326,
        occupied: [270],
        visible: true,
        blockedAt: null,
        visited: [270, 284, 298, 312, 326, 326],
      },
      {
        name: "354",
        from: 270,
        to: 354,
        occupied: [270],
        visible: true,
        blockedAt: null,
        visited: full,
      },
      {
        name: "212",
        from: 270,
        to: 212,
        occupied: [270],
        visible: true,
        blockedAt: null,
        visited: [270, 241, 212, 212],
      },
      {
        name: "270 misma celda",
        from: 270,
        to: 270,
        occupied: [270],
        visible: true,
        blockedAt: null,
        visited: [270, 270],
      },
      {
        name: "284",
        from: 270,
        to: 284,
        occupied: [270],
        visible: true,
        blockedAt: null,
        visited: [270, 284, 284],
      },
      {
        name: "354 con luchador en 326",
        from: 270,
        to: 354,
        occupied: [270, 326],
        visible: false,
        blockedAt: 326,
        visited: [270, 284, 298, 312, 326],
      },
      {
        name: "354 con luchador invisible en 326",
        from: 270,
        to: 354,
        occupied: [270],
        visible: true,
        blockedAt: null,
        visited: full,
      },
      {
        name: "354 con luchador en destino",
        from: 270,
        to: 354,
        occupied: [270, 354],
        visible: true,
        blockedAt: null,
        visited: full,
      },
      {
        name: "240 con luchador en 255",
        from: 270,
        to: 240,
        occupied: [270, 255],
        visible: false,
        blockedAt: 255,
        visited: [270, 255],
      },
      {
        name: "duelo 312->311",
        from: 312,
        to: 311,
        occupied: [312, 311],
        visible: true,
        blockedAt: null,
        visited: [312, 311, 311],
      },
      {
        name: "duelo 311->312",
        from: 311,
        to: 312,
        occupied: [312, 311],
        visible: true,
        blockedAt: null,
        visited: [311, 312, 312],
      },
    ];
    for (const r of rows) {
      const t = lineOfSightTrace(m, r.from, r.to, new Set(r.occupied));
      expect({ name: r.name, ...t }).toEqual({
        name: r.name,
        visible: r.visible,
        blockedAt: r.blockedAt,
        visited: r.visited,
      });
      expect(lineOfSight(m, r.from, r.to, new Set(r.occupied))).toBe(r.visible);
    }
  });

  it("lineOfSight: height table", () => {
    const run = (
      overrides: Record<number, Partial<CellData>>,
      from: number,
      to: number,
      occupied: number[],
    ) => lineOfSightTrace(makeTestMap(overrides), from, to, new Set(occupied));
    // A: 298 con level 9, destino ocupado
    expect(run({ 298: cell(9, 1) }, 270, 326, [270, 326])).toMatchObject({
      visible: false,
      blockedAt: 298,
    });
    // B: igual que A con el destino vacío (zE sube 1,5)
    expect(run({ 298: cell(9, 1) }, 270, 326, [270]).visible).toBe(true);
    // C: 298 con level 8, destino ocupado
    expect(run({ 298: cell(8, 1) }, 270, 326, [270, 326]).visible).toBe(true);
    // D: 298 con level 8 y slope 2 (altura 1,5)
    expect(run({ 298: cell(8, 2) }, 270, 326, [270, 326])).toMatchObject({
      visible: false,
      blockedAt: 298,
    });
    // E: lanzador en level 9 y 298 en level 9
    expect(
      run({ 270: cell(9, 1), 298: cell(9, 1) }, 270, 326, [270, 326]).visible,
    ).toBe(true);
    // F: 298 inactiva
    expect(run({ 298: { active: 0 } }, 270, 326, [270, 326])).toMatchObject({
      visible: false,
      blockedAt: 298,
    });
    // G: 270 -> 354 con 312 en level 9
    expect(run({ 312: cell(9, 1) }, 270, 354, [270, 354])).toMatchObject({
      visible: false,
      blockedAt: 312,
    });
  });

  it("lineOfSight: matches reference json", () => {
    const entry = Object.values(rawJson)[0];
    if (entry === undefined)
      throw new Error("falta fixtures/rules/los-10000.json");
    const ref = JSON.parse(String(entry)) as {
      cases: {
        from: number;
        to: number;
        occupiedTarget: boolean;
        visible: boolean;
        blockedAt: number | null;
        visited: number[];
      }[];
    };
    expect(ref.cases.length).toBeGreaterThan(500);
    const m = map10000();
    for (const c of ref.cases) {
      const occ = new Set([c.from]);
      if (c.occupiedTarget) occ.add(c.to);
      const t = lineOfSightTrace(m, c.from, c.to, occ);
      expect({ ...c, ...t }).toEqual({ ...c });
    }
  });

  it("lineOfSight: invisible fighter does not block", () => {
    const m = map10000();
    // El luchador invisible no está en `occupied`: no bloquea.
    expect(lineOfSight(m, 270, 354, new Set([270]))).toBe(true);
    expect(lineOfSight(m, 270, 354, new Set([270, 326]))).toBe(false);
  });

  it("lineOfSight: properties", () => {
    const flat = makeTestMap();
    for (const a of [0, 14, 100, 270, 478]) {
      expect(lineOfSight(flat, a, a, new Set())).toBe(true);
    }
    for (let a = 0; a < 479; a += 37) {
      for (let b = 0; b < 479; b += 41) {
        expect(lineOfSight(flat, a, b, new Set([a]))).toBe(true);
      }
    }
    expect(lineOfSight(flat, 270, 9999, new Set())).toBe(false);
  });
});

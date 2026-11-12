import { describe, expect, it } from "vitest";
import { buildMapState } from "../../src/map/mapState";
import {
  type CellData,
  decodeCell,
  lineOfSight,
  lineOfSightTrace,
  type PathMap,
} from "../../src/rules";
import { cellsOf, loadMapFixture, plainOf } from "./mapFixtures";

/** Tablas del Java real (`tools/rules-ref`): 10000, 6731 y 31408. */
const rawJson = import.meta.glob("../../../../fixtures/rules/los-*.json", {
  query: "?raw",
  import: "default",
  eager: true,
});

interface LosRef {
  map: number;
  width: number;
  cellCount: number;
  modernTerrain: boolean;
  occupiedFrom: string[];
  occupiedBoth: string[];
  traces: {
    from: number;
    to: number;
    occupied: number[];
    visible: boolean;
    blockedAt: number | null;
    visited: number[];
    javaException?: boolean;
  }[];
}

function losRefs(): LosRef[] {
  return Object.values(rawJson).map((t) => JSON.parse(String(t)) as LosRef);
}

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
    // Java 1.8.102 compilado (`tools/rules-ref`): matriz completa lanzador x destino de cada mapa
    // (lanzador ocupado; lanzador y destino ocupados) y trazas con ocupaciones al azar.
    const refs = losRefs();
    expect(refs.map((r) => r.map).sort((a, b) => a - b)).toEqual([
      6731, 10000, 31408,
    ]);
    for (const ref of refs) {
      const m: PathMap = {
        width: ref.width,
        cellCount: ref.cellCount,
        cells: cellsOf(ref.map),
      };
      expect(m.cells.some((c) => c.modernHeight !== null)).toBe(
        ref.modernTerrain,
      );
      const mismatches: string[] = [];
      for (const [matrix, both] of [
        [ref.occupiedFrom, false],
        [ref.occupiedBoth, true],
      ] as const) {
        expect(matrix.length).toBe(ref.cellCount);
        for (let from = 0; from < ref.cellCount; from++) {
          const row = matrix[from] as string;
          for (let to = 0; to < ref.cellCount; to++) {
            const occ = new Set([from]);
            if (both) occ.add(to);
            const got = lineOfSight(m, from, to, occ);
            if (got !== (row.charAt(to) === "T") && mismatches.length < 10) {
              mismatches.push(`${ref.map} ${from}->${to} both=${both}`);
            }
          }
        }
      }
      expect(mismatches).toEqual([]);
      expect(ref.traces.length).toBeGreaterThan(1000);
      for (const c of ref.traces) {
        const t = lineOfSightTrace(m, c.from, c.to, new Set(c.occupied));
        const { javaException: _, ...want } = c;
        expect({ map: ref.map, ...want, ...t }).toEqual({
          map: ref.map,
          ...want,
        });
      }
    }
    // Sprint 54: con la batería entera en paralelo pasa de los 5 s por defecto.
  }, 30_000);

  it("lineOfSight: Java Math.round at 0.49999999999999994", () => {
    // Revisión de T3 contra el Java compilado: `slope * xo + icpt` da 0.49999999999999994 en
    // 15 -> 74; `Math.round` de Java (y de JS) da 0, `floor(v + 0.5)` daba 1 y se saltaba la 45.
    expect(lineOfSightTrace(map10000(), 15, 74, new Set([15]))).toEqual({
      visible: true,
      blockedAt: null,
      visited: [15, 30, 45, 59, 74, 74],
    });
  });

  it("lineOfSight: modern terrain of map 31408 (GDM)", () => {
    // `GameCase.java:91-96`: en los mapas modernos admitidos la altura es `floor * 27f / 860f`.
    // Java compilado: `checkView(31408, 87, 462)` con luchador en 87 da `false`.
    const fx = loadMapFixture(31408);
    const built = buildMapState({
      kind: "map.dataFull",
      mapId: fx.id,
      date: fx.date,
      width: fx.width,
      height: fx.height,
      backgroundId: 0,
      musicId: 0,
      ambianceId: 0,
      outdoor: true,
      capabilities: 0,
      mapData: plainOf(31408),
    });
    if (!built.ok) throw new Error(built.error);
    expect(lineOfSight(built.grid, 87, 462, new Set([87]))).toBe(false);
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

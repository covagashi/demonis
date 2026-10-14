import { describe, expect, it } from "vitest";

import {
  type CellData,
  cellToCode,
  cellToXY,
  decodeCell,
  decodePath,
  distance,
  encodePath,
  expandPath,
  findPath,
  neighbor,
  type PathMap,
} from "../../src/rules";
import { cellsOf } from "./mapFixtures";
import { PATH_CASES } from "./pathCases";

const W = 15;

/** Mapa real 10000 (479 celdas, 238 caminables). */
function map10000(): PathMap {
  return { width: W, cellCount: 479, cells: cellsOf(10000) };
}

/** Celda plana, activa y con `movement 4` (la base de los mapas sintéticos). */
const BASE_CELL = decodeCell("HhGaeaaaaa");

/**
 * Mapa sintético `w x h` con todas las celdas `movement 4` y nivel 7. `overrides` pisa campos
 * de celdas concretas (por id).
 */
export function makeTestMap(
  w: number,
  h: number,
  overrides: Readonly<Record<number, Partial<CellData>>> = {},
): PathMap {
  const count = w * h + (w - 1) * (h - 1);
  const cells: CellData[] = [];
  for (let i = 0; i < count; i++) cells.push({ ...BASE_CELL, ...overrides[i] });
  return { width: w, cellCount: count, cells };
}

const FIGHT4 = { fight: true, diagonals: false } as const;
const WALK8 = { fight: false, diagonals: true } as const;
const WALK4 = { fight: false, diagonals: false } as const;

describe("findPath", () => {
  it("findPath: map 10000 table", () => {
    const m = map10000();
    const rows: {
      name: string;
      from: number;
      to: number;
      opts: Parameters<typeof findPath>[3];
      want: number[] | null;
    }[] = [
      {
        name: "28->100 8 dir",
        from: 28,
        to: 100,
        opts: WALK8,
        want: [57, 86, 100],
      },
      {
        name: "28->100 4 dir",
        from: 28,
        to: 100,
        opts: WALK4,
        want: [42, 56, 70, 85, 100],
      },
      {
        name: "100->400 8 dir",
        from: 100,
        to: 400,
        opts: WALK8,
        want: [
          114, 128, 142, 156, 170, 184, 198, 212, 226, 255, 284, 313, 342, 371,
          400,
        ],
      },
      {
        name: "100->400 4 dir",
        from: 100,
        to: 400,
        opts: WALK4,
        want: [
          114, 128, 142, 156, 170, 184, 198, 212, 226, 240, 254, 268, 282, 297,
          312, 327, 342, 356, 370, 385, 400,
        ],
      },
      {
        name: "28->100 4 dir fight maxSteps 5",
        from: 28,
        to: 100,
        opts: { ...FIGHT4, maxSteps: 5 },
        want: [42, 56, 70, 85, 100],
      },
      {
        name: "28->100 4 dir fight maxSteps 4",
        from: 28,
        to: 100,
        opts: { ...FIGHT4, maxSteps: 4 },
        want: null,
      },
      {
        name: "28->100 4 dir fight blockers {56}",
        from: 28,
        to: 100,
        opts: { ...FIGHT4, blockers: new Set([56]) },
        want: [42, 57, 71, 85, 100],
      },
      {
        name: "28->100 8 dir walk blockers {57}",
        from: 28,
        to: 100,
        opts: { ...WALK8, blockers: new Set([57]) },
        want: [42, 71, 100],
      },
      {
        name: "28->100 8 dir walk blockers {100} (destination)",
        from: 28,
        to: 100,
        opts: { ...WALK8, blockers: new Set([100]) },
        want: [57, 86, 100],
      },
      {
        name: "28->100 4 dir fight blockers {100} (destination)",
        from: 28,
        to: 100,
        opts: { ...FIGHT4, blockers: new Set([100]) },
        want: null,
      },
      {
        name: "400->457 8 dir",
        from: 400,
        to: 457,
        opts: WALK8,
        want: [414, 428, 457],
      },
    ];
    expect(rows).toHaveLength(11);
    for (const r of rows) {
      expect(findPath(m, r.from, r.to, r.opts), r.name).toEqual(r.want);
    }
  });

  it("findPath: GA001 strings of the table", () => {
    const m = map10000();
    const modes = [WALK8, WALK4, WALK8, WALK4];
    PATH_CASES.forEach((c, i) => {
      const to = c.path[c.path.length - 1] as number;
      const path = findPath(m, c.from, to, modes[i] as typeof WALK8);
      expect(path, c.name).toEqual(c.path);
      expect(encodePath([c.from, ...(path ?? [])], W), c.name).toBe(c.blocks);
    });
    expect(`GA001${encodePath([28, 57, 86, 100], W)}`).toBe("GA001cbwdbK");
  });

  it("findPath: from == to returns []", () => {
    expect(findPath(map10000(), 100, 100, WALK8)).toEqual([]);
    expect(findPath(makeTestMap(15, 17), 5, 5, FIGHT4)).toEqual([]);
  });

  it("findPath: unknown cells return null", () => {
    const m = makeTestMap(15, 17);
    expect(findPath(m, -1, 5, WALK8)).toBeNull();
    expect(findPath(m, 5, 479, WALK8)).toBeNull();
    expect(findPath(m, 5, -3, WALK8)).toBeNull();
  });

  it("findPath: level jump >= 2 blocked", () => {
    // Pared de dos filas dobles completas a nivel 9 (ids 203..260), el resto a nivel 7.
    const wall: Record<number, Partial<CellData>> = {};
    for (let id = 203; id <= 260; id++) wall[id] = { groundLevel: 9 };
    const m = makeTestMap(15, 17, wall);
    expect(findPath(m, 100, 400, WALK8)).toBeNull();
    expect(findPath(m, 100, 400, WALK4)).toBeNull();
    // Un salto de 1 nivel sí se cruza.
    const slope: Record<number, Partial<CellData>> = {};
    for (let id = 203; id <= 260; id++) slope[id] = { groundLevel: 8 };
    const ok = findPath(makeTestMap(15, 17, slope), 100, 400, WALK8);
    expect(ok).not.toBeNull();
    expect(ok?.at(-1)).toBe(400);
  });

  it("findPath: inactive cells are not walkable", () => {
    const wall: Record<number, Partial<CellData>> = {};
    for (let id = 203; id <= 260; id++) wall[id] = { active: 0 };
    expect(findPath(makeTestMap(15, 17, wall), 100, 400, WALK8)).toBeNull();
  });

  it("findPath: movement 1 only as destination", () => {
    // Línea recta 100 -> 156 por d (+14); 128 (a mitad) es movement 1.
    const m = makeTestMap(15, 17, { 128: { movement: 1 } });
    const around = findPath(m, 100, 156, WALK4);
    expect(around).not.toBeNull();
    expect(around).not.toContain(128);
    expect(around?.at(-1)).toBe(156);
    // Como destino se alcanza, y el coste -1000 lo hace preferible.
    expect(findPath(m, 100, 128, WALK4)).toEqual([114, 128]);
    expect(findPath(m, 100, 128, FIGHT4)).toEqual([114, 128]);
    // En 8 direcciones también se rodea.
    expect(findPath(m, 100, 156, WALK8)).not.toContain(128);
  });

  it("findPath: triggers avoided out of fight", () => {
    const m = makeTestMap(15, 17, { 128: { isTrigger: true } });
    const straight = [114, 128, 142, 156];
    expect(findPath(m, 100, 156, FIGHT4)).toEqual(straight);
    const walk = findPath(m, 100, 156, WALK4);
    expect(walk).not.toContain(128);
    expect(walk?.at(-1)).toBe(156);
    expect(findPath(m, 100, 156, WALK8)).not.toContain(128);
    // Como destino se pisa.
    expect(findPath(m, 100, 128, WALK4)).toEqual([114, 128]);
  });

  it("findPath: unwalkable layer object 7020", () => {
    const m = makeTestMap(15, 17, { 128: { isUnwalkableObject: true } });
    for (const opts of [FIGHT4, WALK4, WALK8]) {
      const p = findPath(m, 100, 156, opts);
      expect(p).not.toContain(128);
      expect(p?.at(-1)).toBe(156);
    }
    // Como destino se pisa.
    expect(findPath(m, 100, 128, WALK4)).toEqual([114, 128]);
  });

  it("findPath: truncates at first movement 0", () => {
    // Destino no caminable: el camino llega hasta la celda previa.
    const dest = makeTestMap(15, 17, { 156: { movement: 0 } });
    expect(findPath(dest, 100, 156, WALK4)).toEqual([114, 128, 142]);
    // Barrera completa de movement 0 (fila doble 7, ids 203..231): se corta antes de ella.
    const barrier: Record<number, Partial<CellData>> = {};
    for (let id = 203; id <= 231; id++) barrier[id] = { movement: 0 };
    const m = makeTestMap(15, 17, barrier);
    for (const opts of [WALK8, WALK4]) {
      const p = findPath(m, 100, 400, opts);
      expect(p).not.toBeNull();
      expect(p?.length).toBeGreaterThan(0);
      expect(p?.every((id) => id < 203)).toBe(true);
    }
  });

  it("findPath: irregular map 7787 uses all its 180 cells", () => {
    // 8x12 declarado, 180 celdas reales: las ids 173..179 existen y son caminables (el servidor
    // las tiene), así que el A* puede llegar a ellas con cellCount = cells.length.
    const cells = cellsOf(7787);
    const m: PathMap = { width: 8, cellCount: cells.length, cells };
    const p = findPath(m, 0, 179, WALK8);
    expect(p?.at(-1)).toBe(179);
    // Con el recuento regular (173) esa celda no existe.
    expect(findPath({ ...m, cellCount: 173 }, 0, 179, WALK8)).toBeNull();
  });

  it("findPath: maxSteps limits the accumulated base cost", () => {
    const m = makeTestMap(15, 17);
    // 8 dir: 100 -> 142 son 3 pasos d (coste 1 cada uno).
    expect(findPath(m, 100, 142, { ...WALK8, maxSteps: 3 })).toEqual([
      114, 128, 142,
    ]);
    expect(findPath(m, 100, 142, { ...WALK8, maxSteps: 2 })).toBeNull();
    // Un paso ortogonal (dir a) cuesta 1.5.
    expect(findPath(m, 100, 101, { ...WALK8, maxSteps: 1 })).toBeNull();
    expect(findPath(m, 100, 101, { ...WALK8, maxSteps: 1.5 })).toEqual([101]);
  });

  it("findPath: tie-break prefers the most recently opened node", () => {
    // Calculado a mano (revisión final): de 100 a 129 = (x+1, y+1) en 4 direcciones hay dos
    // caminos de igual coste, por 115 (b y luego d) o por 114 (d y luego b). El nodo inicial
    // abre 115 (índice 0) y después 114 (índice 1), los dos con f = 1 + 0.5 + 1/3 + 1. El
    // recorrido de la entrada más reciente a la más antigua con `<` estricto elige 114; la
    // regla contraria daría [115, 129].
    expect(findPath(makeTestMap(15, 17), 100, 129, WALK4)).toEqual([114, 129]);
    // El mismo empate en mapas reales (7411 a mano; 10000 con el port de referencia).
    expect(
      findPath(
        { width: W, cellCount: 479, cells: cellsOf(7411) },
        242,
        271,
        WALK4,
      ),
    ).toEqual([256, 271]);
    expect(findPath(map10000(), 140, 256, WALK4)).toEqual([
      154, 168, 182, 196, 211, 226, 241, 256,
    ]);
    // Determinista entre llamadas.
    expect(findPath(map10000(), 100, 400, WALK8)).toEqual(
      findPath(map10000(), 100, 400, WALK8),
    );
  });

  it("findPath: updating an open node keeps its insertion position", () => {
    // Paso 6: reasignar un nodo que ya está en abierto no lo mueve al final (AVM1 conserva la
    // posición de una propiedad reasignada). Casos de regresión del port de referencia
    // (comprobado contra el bytecode de `Pathfinding.pathFind` en la revisión final): si el
    // nodo actualizado pasara a ser el más reciente, los dos caminos cambian de forma.
    expect(
      findPath(
        { width: W, cellCount: 479, cells: cellsOf(7411) },
        265,
        349,
        WALK8,
      ),
    ).toEqual([294, 308, 322, 336, 350, 349]);
    expect(
      findPath(
        { width: W, cellCount: 479, cells: cellsOf(6) },
        436,
        320,
        WALK4,
      ),
    ).toEqual([422, 408, 394, 379, 364, 349, 335, 320]);
  });

  it("findPath: +3 on even neighborhood index for movement 0 and 1", () => {
    // Calculado a mano: 129 es movement 1 (destino). Por 114 se llega con el índice 0 (b, par):
    // v = 11/6 + 1 + 1000 + 3 - 1000; por 115 con el índice 1 (d, impar): v = 11/6 + 1 + 1000
    // - 1000. Gana 115. Sin el +3, o aplicando la paridad a la dirección (1, 3, 5, 7 en 4
    // direcciones, siempre impar), empatarían y el desempate daría [114, 129].
    const m = makeTestMap(15, 17, { 129: { movement: 1 } });
    expect(findPath(m, 100, 129, WALK4)).toEqual([115, 129]);
    expect(findPath(m, 100, 129, FIGHT4)).toEqual([115, 129]);
    // Mapa real 4 (destino 265 con movement 0, port de referencia).
    expect(
      findPath(
        { width: W, cellCount: 479, cells: cellsOf(4) },
        380,
        265,
        WALK4,
      ),
    ).toEqual([366, 352, 338, 324, 309, 294, 279]);
  });

  it("findPath: paths are connected and avoid movement 0 on map 10000", () => {
    const m = map10000();
    const walkable: number[] = [];
    m.cells.forEach((c, i) => {
      if (c.movement >= 2) walkable.push(i);
    });
    const rand = mulberry32(42);
    for (let k = 0; k < 200; k++) {
      const from = walkable[Math.floor(rand() * walkable.length)] as number;
      const to = walkable[Math.floor(rand() * walkable.length)] as number;
      for (const opts of [WALK8, WALK4, FIGHT4]) {
        const p = findPath(m, from, to, opts);
        if (p === null) continue;
        expect(p.at(-1) ?? from).toBe(to);
        let prev = from;
        for (const c of p) {
          const dirs = opts.diagonals ? [0, 1, 2, 3, 4, 5, 6, 7] : [1, 3, 5, 7];
          expect(
            dirs.some((d) => neighbor(prev, d, W, 479) === c),
            `${prev} -> ${c}`,
          ).toBe(true);
          expect(m.cells[c]?.movement).toBeGreaterThanOrEqual(2);
          prev = c;
        }
        // Un camino de 4 direcciones mide la distancia Manhattan como mínimo.
        if (!opts.diagonals) {
          expect(p.length).toBeGreaterThanOrEqual(distance(from, to, W));
        }
      }
    }
  });

  it("findPath: encoded path expands back to the same cells", () => {
    const m = map10000();
    const p = findPath(m, 28, 100, WALK8) as number[];
    const wire = `a${cellToCode(28)}${encodePath([28, ...p], W)}`;
    expect(expandPath(decodePath(wire), W, 479)).toEqual([28, ...p]);
  });

  it("findPath: 1000 random queries under 1s", () => {
    const m = map10000();
    const walkable: number[] = [];
    m.cells.forEach((c, i) => {
      if (c.movement >= 2) walkable.push(i);
    });
    const rand = mulberry32(2026);
    const pairs: [number, number][] = [];
    for (let k = 0; k < 1000; k++) {
      pairs.push([
        walkable[Math.floor(rand() * walkable.length)] as number,
        walkable[Math.floor(rand() * walkable.length)] as number,
      ]);
    }
    const t0 = performance.now();
    let found = 0;
    for (const [a, b] of pairs) {
      if (findPath(m, a, b, WALK8) !== null) found++;
    }
    const ms = performance.now() - t0;
    // Umbral documentado: 1000 ms para 1000 consultas (la ejecución típica va en decenas de ms).
    expect(ms).toBeLessThan(1000);
    expect(found).toBeGreaterThan(900);
  });

  it("helpers: cellToXY sanity for the corridor tests", () => {
    // 100 -> 156 por d (+14) mantiene x y suma 1 a y en cada paso.
    const a = cellToXY(100, W);
    const b = cellToXY(156, W);
    expect(b.x - a.x).toBe(0);
    expect(b.y - a.y).toBe(4);
  });
});

/** PRNG determinista (mulberry32) para los tests con consultas aleatorias. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

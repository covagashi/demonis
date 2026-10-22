import { describe, expect, it } from "vitest";

import { findPath, type PathMap, reachableCells } from "../../src/rules";
import { cellsOf } from "./mapFixtures";

const map: PathMap = { width: 15, cellCount: 479, cells: cellsOf(10000) };

describe("reachableCells", () => {
  it("reachableCells: bfs matches findPath", () => {
    const walkable: number[] = [];
    for (let c = 0; c < map.cellCount; c++) {
      const cell = map.cells[c];
      if (cell && cell.active !== 0 && cell.movement >= 2) walkable.push(c);
    }
    const stride = Math.floor(walkable.length / 20);
    const origins = walkable.filter((_, k) => k % stride === 0).slice(0, 20);
    expect(origins.length).toBe(20);
    for (const pm of [3, 6]) {
      for (const from of origins) {
        const occupied = new Set<number>([from + 14]);
        const reach = reachableCells(map, from, pm, occupied);
        expect(reach.has(from)).toBe(false);
        expect(reach.has(from + 14)).toBe(false);
        for (const [cell, steps] of reach) {
          expect(steps).toBeGreaterThanOrEqual(1);
          expect(steps).toBeLessThanOrEqual(pm);
          const p = findPath(map, from, cell, {
            fight: true,
            diagonals: false,
            maxSteps: pm,
            blockers: occupied,
          });
          expect(p, `${from}->${cell} pm ${pm}`).not.toBeNull();
          expect((p as number[]).length).toBeLessThanOrEqual(pm);
        }
      }
    }
  });

  it("reachableCells: pm grows the set and 0 is empty", () => {
    expect(reachableCells(map, 270, 0, new Set()).size).toBe(0);
    const a = reachableCells(map, 270, 3, new Set()).size;
    const b = reachableCells(map, 270, 6, new Set()).size;
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
  });

  it("reachableCells: occupied cells block the way", () => {
    const free = reachableCells(map, 270, 1, new Set());
    const blocked = reachableCells(map, 270, 1, new Set([...free.keys()]));
    expect(blocked.size).toBe(0);
  });
});

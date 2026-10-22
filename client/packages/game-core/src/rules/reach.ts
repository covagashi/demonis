/**
 * Celdas alcanzables en pelea (sprint 17 T4). BFS de 4 direcciones con las mismas exclusiones que
 * `findPath` en pelea (`pathfinding.ts`, paso 4): celda inexistente o salto de borde, desnivel de
 * 2 o más, `active == 0`, `fightMovement` 0 o 1 (terreno moderno de la 1.8.102, T3b), objeto no caminable y celdas ocupadas. Los triggers no
 * se excluyen en pelea.
 */

import { neighbor } from "./grid";
import { fightMovement } from "./mapdata";
import type { PathMap } from "./pathfinding";

/** Direcciones ortogonales (`+w, +(w-1), -w, -(w-1)`) dentro de `directionDeltas`. */
const ORTHOGONAL_DIRS = [1, 3, 5, 7] as const;

/** `Map<celda, pasos>` sin la de origen; `pm` pasos como máximo. */
export function reachableCells(
  map: PathMap,
  from: number,
  mp: number,
  occupied: ReadonlySet<number>,
): ReadonlyMap<number, number> {
  const result = new Map<number, number>();
  const start = map.cells[from];
  if (start === undefined || mp <= 0) return result;
  const level = new Map<number, number>([[from, start.groundLevel]]);
  let frontier = [from];
  for (let step = 1; step <= mp && frontier.length > 0; step++) {
    const next: number[] = [];
    for (const cur of frontier) {
      const curLevel = level.get(cur) as number;
      for (const dir of ORTHOGONAL_DIRS) {
        const n = neighbor(cur, dir, map.width, map.cellCount);
        if (n === null || n === from || result.has(n)) continue;
        const cell = map.cells[n];
        if (cell === undefined) continue;
        if (Math.abs(cell.groundLevel - curLevel) >= 2) continue;
        if (cell.active === 0 || fightMovement(cell) <= 1) continue;
        if (cell.isUnwalkableObject || occupied.has(n)) continue;
        result.set(n, step);
        level.set(n, cell.groundLevel);
        next.push(n);
      }
    }
    frontier = next;
  }
  return result;
}

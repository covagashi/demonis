/**
 * Celdas de los sprites enlazados (seguidores y miembros extra de un grupo) (sprint 13, T4).
 * VERIFICADO-CLIENTE `ank/battlefield/utils/Pathfinding.as:387-427` (`getArroundCellNum`) y
 * `ank/battlefield/SpriteHandler.as:91-128` (`addLinkedSprite`). Lógica pura, sin Pixi.
 */

import type { FollowerLook } from "@dc/game-core";
import type { CellData } from "@dc/game-core/rules";
import { neighbor } from "@dc/game-core/rules";

/** `base[childIndex % 8]`: dirección de partida de cada hueco alrededor del padre. */
export const AROUND_BASE: readonly number[] = [2, 6, 4, 0, 3, 5, 1, 7];

/** Dirección de un sprite enlazado recién creado (`Sprite.initialize`, `nDir` ausente). */
export const LINKED_SPRITE_DIR = 1;

/** Lo que necesita el cálculo de un mapa (un `WorldMapModel` lo cumple). */
export interface FollowerMap {
  width: number;
  cells: ReadonlyArray<Pick<CellData, "active" | "movement">>;
}

/**
 * `cell + delta[(AROUND_BASE[childIndex % 8] + dir) % 8]` con
 * `delta = [1, w, 2w-1, w-1, -1, -w, -2w+1, -(w-1)]` (`directionDeltas`); devuelve `cell` si la
 * celda resultante no existe, no es activa, salta de borde (`|Δx pantalla| > 53`, como `neighbor`)
 * o tiene `movement == 0`.
 */
export function aroundCell(
  map: FollowerMap,
  cell: number,
  dir: number,
  childIndex: number,
): number {
  const slot = ((Math.trunc(childIndex) % 8) + 8) % 8;
  const d = ((((AROUND_BASE[slot] ?? 0) + Math.trunc(dir)) % 8) + 8) % 8;
  // `neighbor` ya descarta ids fuera del mapa y el salto de borde (`|Δx| > 53`).
  const target = neighbor(cell, d, map.width, map.cells.length);
  if (target === null) return cell;
  const data = map.cells[target];
  if (data === undefined || !data.active || data.movement === 0) return cell;
  return target;
}

/**
 * Celda de cada sprite enlazado, en el orden de `followers`: `linkedTo: "actor"` usa la celda y
 * la dirección del padre; `linkedTo: "previous"` usa la celda del anterior de la lista (el padre
 * si es el primero) y `LINKED_SPRITE_DIR` como dirección (la del padre si es el primero).
 *
 */
export function followerCells(
  map: FollowerMap,
  parentCell: number,
  parentDir: number,
  followers: readonly Pick<FollowerLook, "childIndex" | "linkedTo">[],
): number[] {
  const cells: number[] = [];
  let prev = parentCell;
  followers.forEach((f, i) => {
    const fromPrevious = f.linkedTo === "previous" && i > 0;
    const base = fromPrevious ? prev : parentCell;
    const dir = fromPrevious ? LINKED_SPRITE_DIR : parentDir;
    const cell = aroundCell(map, base, dir, f.childIndex);
    cells.push(cell);
    prev = cell;
  });
  return cells;
}

/**
 * Dirección del miembro `i >= 1` de un grupo de monstruos: `[1, 3, 5, 7][i % 4]` (sustituye al
 * `random(4) * 2 + 1` del Flash, `GameIn.as:247`).
 */
export function groupMemberDir(i: number): number {
  return [1, 3, 5, 7][((Math.trunc(i) % 4) + 4) % 4] ?? 1;
}

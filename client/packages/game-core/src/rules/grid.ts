/**
 * Geometría de la rejilla (contrato C5, sprint 11 T2): id de celda a pantalla, coordenadas
 * lógicas, distancias y vecinos. Fuentes: `docs/research/04-reglas-cliente.md` §1.2-1.6;
 * VERIFICADO-CLIENTE `ank/battlefield/MapHandler.as:166-204` (zigzag), `utils/Pathfinding.as:151,
 * 245-255, 422, 589-593`, `mc/Sprite.as:188-192`, `datacenter/Cell.as:25-28`; servidor
 * `02-game/src/common/PathFinding.java:705-740, 2279-2292, 2631-2634`.
 */

import { CELL_H, CELL_W, LEVEL_H } from "./constants";
import type { CellData } from "./mapdata";

export interface Point {
  x: number;
  y: number;
}

/**
 * Deltas de id de las 8 direcciones (`GetCaseIDFromDirrection`, `PathFinding.java:705-728`):
 * `[+1, +w, +(2w-1), +(w-1), -1, -w, -(2w-1), -(w-1)]`. Vive aquí y no en `directions.ts` para
 * que los dos ficheros no se importen entre sí.
 */
export function directionDeltas(mapWidth: number): readonly number[] {
  const w = mapWidth;
  return [1, w, 2 * w - 1, w - 1, -1, -w, -(2 * w - 1), -(w - 1)];
}

/**
 * Centro del rombo de la celda en píxeles de Flash. `groundLevel` (por defecto 7, sin
 * desplazamiento) sube la celda `20 px` por nivel por encima del 7.
 */
export function cellToScreen(
  cellId: number,
  mapWidth: number,
  groundLevel = 7,
): Point {
  const row2 = Math.floor(cellId / (2 * mapWidth - 1));
  const col = cellId - row2 * (2 * mapWidth - 1);
  const x =
    col < mapWidth ? col * CELL_W : (col - mapWidth) * CELL_W + CELL_W / 2;
  const y = col < mapWidth ? row2 * CELL_H : row2 * CELL_H + CELL_H / 2;
  return { x, y: y - (groundLevel - 7) * LEVEL_H };
}

/**
 * Coordenadas lógicas «en diagonal» que usan el servidor y el cliente para distancias, alcance
 * y alineación (`PathFinding.java:2278-2291`). La división de `x` es entera como en Java
 * (`Math.trunc`).
 */
export function cellToXY(cellId: number, mapWidth: number): Point {
  const r = Math.floor(cellId / (2 * mapWidth - 1));
  const c = cellId - r * (2 * mapWidth - 1);
  const y = r - (c % mapWidth);
  const x = Math.trunc((cellId - (mapWidth - 1) * y) / mapWidth);
  return { x, y };
}

/** Inversa de `cellToXY`: `x*w + y*(w-1)` (`PathFinding.java:2630-2633`). */
export function xyToCell(x: number, y: number, mapWidth: number): number {
  return x * mapWidth + y * (mapWidth - 1);
}

/** Distancia Manhattan en coordenadas lógicas; 0 si las celdas coinciden (`PathFinding.java:731-740`). */
export function distance(a: number, b: number, mapWidth: number): number {
  if (a === b) return 0;
  const pa = cellToXY(a, mapWidth);
  const pb = cellToXY(b, mapWidth);
  return Math.abs(pa.x - pb.x) + Math.abs(pa.y - pb.y);
}

/**
 * Celda vecina en la dirección `dir` (0..7) o `null`. Descarta ids negativos, ids
 * `>= cellCount` y el salto de borde del cliente: si la `x` de pantalla de la vecina difiere
 * más de 53 px de la de origen, no es contigua (`Pathfinding.as:151,422`; el servidor no lo
 * tiene). Sin `cellCount` no detecta ids por encima del mapa.
 */
export function neighbor(
  cellId: number,
  dir: number,
  mapWidth: number,
  cellCount = Number.POSITIVE_INFINITY,
): number | null {
  const delta = directionDeltas(mapWidth)[dir];
  if (delta === undefined) return null;
  const target = cellId + delta;
  if (target < 0 || target >= cellCount) return null;
  const dx = Math.abs(
    cellToScreen(target, mapWidth).x - cellToScreen(cellId, mapWidth).x,
  );
  return dx > CELL_W ? null : target;
}

/**
 * Desplazamiento vertical del sprite sobre su celda: `-(altura - floor(altura)) * 20`, es decir
 * `-10` en una pendiente (`Sprite.as:188-192`) y `0` en suelo plano.
 */
export function spriteYOffset(cell: Pick<CellData, "height">): number {
  return 0 - (cell.height - Math.floor(cell.height)) * LEVEL_H;
}

/**
 * `y` del suelo plano de la celda, la que se usa para orientar sprites:
 * `y - (7 - groundLevel) * 20` (`Cell.as:25-28`), independiente del nivel.
 */
export function rootY(
  cellId: number,
  mapWidth: number,
  groundLevel: number,
): number {
  return (
    cellToScreen(cellId, mapWidth, groundLevel).y - (7 - groundLevel) * LEVEL_H
  );
}

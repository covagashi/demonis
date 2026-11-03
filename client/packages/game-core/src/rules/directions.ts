/**
 * Las 8 direcciones y sus utilidades (contrato C5, sprint 11 T2). Fuentes:
 * `docs/research/04-reglas-cliente.md` §1.5; deltas del servidor `PathFinding.java:705-728`;
 * VERIFICADO-CLIENTE `ank/battlefield/utils/Pathfinding.as:280-311, 328-386, 428-431`.
 *
 * Dirección | letra | delta de id   | en pelea
 *     0     |   a   | +1            | no
 *     1     |   b   | +w            | sí
 *     2     |   c   | +(2w-1)       | no
 *     3     |   d   | +(w-1)        | sí
 *     4     |   e   | -1            | no
 *     5     |   f   | -w            | sí
 *     6     |   g   | -(2w-1)       | no
 *     7     |   h   | -(w-1)        | sí
 */

import { cellToXY, directionDeltas } from "./grid";

/** Letras de dirección en los caminos: `a..h` = 0..7 (índice en `HASH`). */
export const DIRECTION_LETTERS = "abcdefgh";

/**
 * Dirección de `a` a `b` (cliente `getDirection`): si `b - a` coincide con el delta de una
 * dirección, esa; si no, por coordenadas lógicas
 * `dx == 0 ? (dy > 0 ? 3 : 7) : (dx > 0 ? 1 : 5)`.
 */
export function directionBetween(
  a: number,
  b: number,
  mapWidth: number,
): number {
  const diff = b - a;
  const deltas = directionDeltas(mapWidth);
  const exact = deltas.indexOf(diff);
  if (exact !== -1) return exact;
  const pa = cellToXY(a, mapWidth);
  const pb = cellToXY(b, mapWidth);
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  if (dx === 0) return dy > 0 ? 3 : 7;
  return dx > 0 ? 1 : 5;
}

/**
 * Orientación de un sprite por vector de pantalla (`Pathfinding.as:328-386`).
 * Con 8 direcciones, `a = atan2(y2-y1, x2-x1)`: `[-pi/8, pi/8)` es 0, `[pi/8, pi/3)` 1,
 * `[pi/3, 2pi/3)` 2, `[2pi/3, 7pi/8)` 3, `[-7pi/8, -2pi/3)` 5, `[-2pi/3, -pi/3)` 6,
 * `[-pi/3, -pi/8)` 7 y el resto 4. Con 4, cuadrantes: `x>=0,y>=0` 1, `x<0,y>=0` 3, `x<0,y<0` 5,
 * `x>=0,y<0` 7.
 */
export function directionFromPixels(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  allDirections: boolean,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (!allDirections) {
    if (dx >= 0) return dy >= 0 ? 1 : 7;
    return dy >= 0 ? 3 : 5;
  }
  const a = Math.atan2(dy, dx);
  const pi = Math.PI;
  if (a >= -pi / 8 && a < pi / 8) return 0;
  if (a >= pi / 8 && a < pi / 3) return 1;
  if (a >= pi / 3 && a < (2 * pi) / 3) return 2;
  if (a >= (2 * pi) / 3 && a < (7 * pi) / 8) return 3;
  if (a >= (-7 * pi) / 8 && a < (-2 * pi) / 3) return 5;
  if (a >= (-2 * pi) / 3 && a < -pi / 3) return 6;
  if (a >= -pi / 3 && a < -pi / 8) return 7;
  return 4;
}

/** Dirección contraria: `a<->e, b<->f, c<->g, d<->h` (`PathFinding.java:851-869`). */
export function opposite(dir: number): number {
  return (dir + 4) % 8;
}

/** Reduce a las 4 direcciones de pelea: `dir | 1` (`Pathfinding.as:428-431`). */
export function to4(dir: number): number {
  return dir | 1;
}

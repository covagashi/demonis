/**
 * Picking por celda (contrato C5, ampliación del sprint 12). Firmas congeladas por T1; el
 * cuerpo lo implementa T3 con test primero (`sprints/sprint-12-renderer-mundo.md`, T3).
 * VERIFICADO-CLIENTE `ank/battlefield/MapHandler.as:208-216` (rombo `i<groundSlope>` por celda
 * activa, profundidad = id de celda) y `Constants.as:18` (`CELL_COORD`).
 */

import { CELL_COORD } from "./constants";
import type { Point } from "./grid";
import { cellToScreen } from "./grid";
import type { CellData } from "./mapdata";

/** Lo mínimo que necesita el picking; `WorldMapModel` y `MapGridData` lo cumplen. */
export interface PickMap {
  width: number;
  cells: ReadonlyArray<
    Pick<CellData, "active" | "groundLevel" | "groundSlope">
  >;
}

/** Vértices `[izquierda, arriba, derecha, abajo]`, en px de Flash (espacio del mapa). */
export type CellPolygon = readonly [Point, Point, Point, Point];

/**
 * Rombo de la celda `cellId`: `CELL_COORD[groundSlope]` desplazado a
 * `cellToScreen(cellId, width, groundLevel)`. Una pendiente fuera de `1..15` usa la 1. No mira
 * `active` (eso es cosa de `pickCell`). Lanza `RangeError` si `cellId` está fuera de
 * `[0, cells.length)`.
 */
export function cellPolygon(map: PickMap, cellId: number): CellPolygon {
  const cell = map.cells[cellId];
  if (!Number.isInteger(cellId) || cell === undefined) {
    throw new RangeError(
      `cellPolygon: celda ${cellId} fuera de [0, ${map.cells.length})`,
    );
  }
  const slope = cell.groundSlope;
  const corners =
    Number.isInteger(slope) && slope >= 1 && slope <= 15
      ? CELL_COORD[slope]
      : CELL_COORD[1];
  const base = cellToScreen(cellId, map.width, cell.groundLevel);
  const [left, top, right, bottom] = (corners ?? []).map(([dx, dy]) => ({
    x: base.x + dx,
    y: base.y + dy,
  }));
  if (
    left === undefined ||
    top === undefined ||
    right === undefined ||
    bottom === undefined
  ) {
    throw new RangeError(`cellPolygon: pendiente ${slope} sin esquinas`);
  }
  return [left, top, right, bottom];
}

/** Punto sobre el segmento `a`-`b` (coordenadas múltiplos de 0.5: el producto es exacto). */
function onSegment(a: Point, b: Point, x: number, y: number): boolean {
  const cross = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
  return (
    cross === 0 &&
    x >= Math.min(a.x, b.x) &&
    x <= Math.max(a.x, b.x) &&
    y >= Math.min(a.y, b.y) &&
    y <= Math.max(a.y, b.y)
  );
}

/** Par-impar con el borde incluido. */
function polygonContains(poly: CellPolygon, x: number, y: number): boolean {
  let inside = false;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i] as Point;
    const b = poly[(i + 1) % poly.length] as Point;
    if (onSegment(a, b, x, y)) return true;
    if (
      a.y > y !== b.y > y &&
      x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x
    ) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Celda bajo el punto `(x, y)` del espacio del mapa: recorre las celdas activas de id mayor a
 * menor y devuelve la primera cuyo rombo contiene el punto (par-impar; un punto sobre un borde
 * cuenta como dentro). `null` si ninguna. No aplica la máscara: eso lo hace quien llama.
 */
export function pickCell(map: PickMap, x: number, y: number): number | null {
  for (let id = map.cells.length - 1; id >= 0; id--) {
    if (map.cells[id]?.active !== 1) continue;
    if (polygonContains(cellPolygon(map, id), x, y)) return id;
  }
  return null;
}

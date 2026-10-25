/**
 * Mapas modernos de Demonis (sprint 29, T13; README §18): lo que cambia el `build` sustituido del
 * loader (`DemonisModernTerrain`, offset `0x31ad33`) en el modelo del mapa antes de dibujarlo.
 * Las piezas salen de la biblioteca propia del mapa (`ModernDecor.tiles`) y el primer plano y los
 * soles los añade `MapRenderer`.
 */

import type { ModernDecor, TileLibrary } from "@dc/assets-runtime";
import { MODERN_SUN_OBJECT } from "@dc/assets-runtime";
import type { WorldMapModel } from "@dc/game-core";
import { cellToScreen } from "@dc/game-core/rules";

/**
 * Modelo que dibuja el Flash: `backgroundNum = 0` (offset `0x03e6`) y `groundLevel` de las
 * celdas de `floors` (`0x01e5`). Sin cambios de altura devuelve las mismas celdas.
 */
export function withModernDecor(
  map: WorldMapModel,
  decor: Pick<ModernDecor, "groundLevels">,
): WorldMapModel {
  let cells = map.cells;
  if (decor.groundLevels.size > 0) {
    cells = map.cells.map((c, id) => {
      const level = decor.groundLevels.get(id);
      return level === undefined || level === c.groundLevel
        ? c
        : { ...c, groundLevel: level };
    });
  }
  return { ...map, backgroundId: 0, cells };
}

/** Rectángulo de la máscara en el espacio del mapa (`left <= x <= right`, `top <= y <= bottom`). */
export interface MaskBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Máscara del Flash en un mapa normal: `(0, 0)` a `((w-1)*53, (h-1)*27)` (`applyMask`). */
export function defaultMaskBounds(
  map: Pick<WorldMapModel, "width" | "height">,
): MaskBounds {
  return {
    left: 0,
    top: 0,
    right: (map.width - 1) * 53,
    bottom: (map.height - 1) * 27,
  };
}

/**
 * `DemonisModernRecette.bounds(map)` (bloque 3617 del loader, offset `0x0741`): parte de
 * `(-26.5, -80)`-`(768.5, 553.5)` y lo amplía con cada celda activa a `x ± 26.5`, `y - 80` e
 * `y + 13.5`. En los mapas modernos es la máscara y el encuadre de la cámara.
 */
export function modernMaskBounds(
  map: Pick<WorldMapModel, "width" | "cells">,
): MaskBounds {
  const b: MaskBounds = { left: -26.5, top: -80, right: 768.5, bottom: 553.5 };
  map.cells.forEach((cell, id) => {
    if (cell.active !== 1) return;
    const p = cellToScreen(id, map.width, cell.groundLevel);
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    b.left = Math.min(p.x - 26.5, b.left);
    b.right = Math.max(p.x + 26.5, b.right);
    b.top = Math.min(p.y - 80, b.top);
    b.bottom = Math.max(p.y + 13.5, b.bottom);
  });
  return b;
}

/** Carga el primer plano (biblioteca del mapa) y el sol (global) a nombre de `owner`. */
export async function preloadModernDecor(
  decor: ModernDecor,
  globalTiles: TileLibrary,
  owner: object,
): Promise<void> {
  await Promise.all([
    decor.foregroundObject === null
      ? Promise.resolve()
      : decor.tiles.load("object", [decor.foregroundObject], owner),
    decor.suns.length === 0
      ? Promise.resolve()
      : globalTiles.load("object", [MODERN_SUN_OBJECT], owner),
  ]);
}

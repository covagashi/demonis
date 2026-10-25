/**
 * Decorado de los mapas modernos de Demonis en el cliente Flash (sprint 29, T13). Es la regla del
 * loader del pack 1.8.102, no la del servidor (`modernTerrain.ts`, `ModernTerrainCells.admits`):
 * el loader solo dibuja con decorado propio los 152 mapas que trae en
 * `_global.DemonisModernTerrain.maps` (los bancos `modern-packs` son 1.685).
 *
 * VERIFICADO-CLIENTE (`loader.swf`, desensamblado con `tools/pipeline/src/avm1/disasm.ts`):
 * - `DemonisModernTerrain.admit(map)` (offset `0x31a8ff`): hay entrada para el id, `width == 15`,
 *   `height == 21`, `data.length == 595` y en cada celda `layerGroundNum == graphics[i][0]`,
 *   `layerObject1Num == 0` y `layerObject2Num == graphics[i][1]`.
 * - `MapHandler.prototype.build` sustituido (offset `0x31ad33`, `0x01e5`): en las celdas de
 *   `floors`, `groundLevel = 7 + floors[i] * 27 / 860` (aritmética de AS2: `Number`, sin
 *   `fround`); el resto conserva el suyo.
 */

import type { CellData } from "./mapdata";

export const MODERN_DECOR_WIDTH = 15;
export const MODERN_DECOR_HEIGHT = 21;
export const MODERN_DECOR_CELLS = 595;

/** Celdas que mira `admit`: suelo y objetos de las dos capas. */
export type ModernDecorCell = Pick<
  CellData,
  "layerGroundNum" | "layerObject1Num" | "layerObject2Num"
>;

export interface ModernDecorMapShape {
  width: number;
  height: number;
  cells: ReadonlyArray<ModernDecorCell>;
}

/**
 * `DemonisModernTerrain.admit`: `graphics` son los `[suelo, objeto de capa 2]` de las 595 celdas
 * que el loader guarda para el mapa (`demonis/modern-terrain/<id>/map.json`).
 */
export function admitModernDecor(
  map: ModernDecorMapShape,
  graphics: ReadonlyArray<readonly [number, number]>,
): boolean {
  if (
    map.width !== MODERN_DECOR_WIDTH ||
    map.height !== MODERN_DECOR_HEIGHT ||
    map.cells.length !== MODERN_DECOR_CELLS ||
    graphics.length !== MODERN_DECOR_CELLS
  ) {
    return false;
  }
  for (let i = 0; i < MODERN_DECOR_CELLS; i++) {
    const c = map.cells[i] as ModernDecorCell;
    const g = graphics[i] as readonly [number, number];
    if (
      c.layerGroundNum !== g[0] ||
      c.layerObject1Num !== 0 ||
      c.layerObject2Num !== g[1]
    ) {
      return false;
    }
  }
  return true;
}

/** `7 + floor * 27 / 860` (`build`, offset `0x01e5`). */
export function modernDecorGroundLevel(floor: number): number {
  return 7 + (floor * 27) / 860;
}

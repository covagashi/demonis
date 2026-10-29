/**
 * Modo táctico del Flash (sprint 34, T1): transformación pura de las celdas de un mapa.
 *
 * Fuentes: VERIFICADO-CLIENTE `ank/battlefield/datacenter/Cell.as:173-213` (`turnTactic`),
 * `ank/battlefield/MapHandler.as:514-597` (`tacticMode`, `tacticModeRefreshCell`),
 * `dofus/Constants.as:354-399` (`getTacticGfx`, `getTacticLayerObject2`),
 * `ank/battlefield/utils/Pathfinding.as:245-255` (`getCaseCoordonnee`, el `cellToXY` de
 * `@dc/game-core`). Contrato en `packages/world/README.md` §20.
 */

import {
  type CellData,
  cellToXY,
  MAP_TRIGGER_LAYEROBJECTS,
  MAP_UNWALKABLE_LAYEROBJECTS,
} from "@dc/game-core/rules";

/** Fondo del modo táctico (`MapHandler.as:531`). */
export const TACTIC_BACKGROUND = 631;
/** Fondo al salir si el mapa no tenía (`savedBackgroundNum == 0`, `MapHandler.as:535-538`). */
export const TACTIC_EMPTY_BACKGROUND = 632;
/** Objeto 1 de una celda con línea de visión y no caminable (`Cell.as:190-193`). */
export const TACTIC_UNWALKABLE_GFX = 10002;
/** Objeto 2 de una celda trigger con línea de visión (`Cell.as:204-207`). */
export const TACTIC_TRIGGER_OBJECT2 = 1030;
/** Objeto 2 que nunca se toca, ni al entrar ni al salir (`Cell.as:200`, `MapHandler.as:579`). */
export const TACTIC_KEEP_OBJECT2 = 25;
/** Celdas con este objeto 2 no cambian en modo táctico (`MapHandler.as:559-562`). */
export const TACTIC_SKIP_OBJECT2: ReadonlySet<number> = new Set([4561, 4562]);
/** Subárea de los ids sin «ColorfulTactic» (`Constants.as:376`, `"1" + 666 + tipo`). */
const NEUTRAL_SUBAREA = "666";

/** Tipo de baldosa de `getTacticGfx`: 0 obstáculo, 1 y 3 caminable en damero. */
export type TacticGfxType = 0 | 1 | 3;

/** Lo que `tacticModeRefreshCell` restaura al salir (`MapHandler.as:576-582`). */
export interface TacticCellBackup {
  layerGroundNum: number;
  groundSlope: number;
  layerObject1Rot: number;
  layerObject1Num: number;
  layerObject2Num: number;
}

export interface TacticCells {
  /** Celdas del mapa en modo táctico; las que no cambian son las mismas referencias. */
  cells: CellData[];
  /** Copia de cada celda transformada, por id (para `restoreTacticCells`). */
  backup: ReadonlyMap<number, TacticCellBackup>;
}

/** Subárea a 3 cifras como `String` y relleno de ceros del Flash (`Constants.as:359-364`). */
function pad3(subarea: number): string {
  let s = String(subarea);
  while (s.length < 3) s = `0${s}`;
  return s;
}

/**
 * `getTacticGfx(subarea, tipo)`: `Number("1" + subárea a 3 cifras + tipo)` con «ColorfulTactic»
 * y `Number("1" + 666 + tipo)` sin ella. Subárea desconocida (`null`): los ids sin color
 * (decisión provisional del sprint 34; el Flash daría `NaN` y no dibujaría nada).
 */
export function tacticGfx(
  subarea: number | null,
  type: TacticGfxType,
  colorful: boolean,
): number {
  const sa = colorful && subarea !== null ? pad3(subarea) : NEUTRAL_SUBAREA;
  return Number(`1${sa}${type}`);
}

/**
 * `getTacticLayerObject2(subarea)`: `Number("20" + subárea a 3 cifras)` con «ColorfulTactic» y
 * `0` sin ella (`Constants.as:380-399`). Subárea desconocida: `0`.
 */
export function tacticObject2(
  subarea: number | null,
  colorful: boolean,
): number {
  return colorful && subarea !== null ? Number(`20${pad3(subarea)}`) : 0;
}

/** Derivados de las capas que el Flash calcula al vuelo (`Cell.as:29-45`, `MapHandler.as:893-899`). */
function withDerived(cell: CellData): CellData {
  return {
    ...cell,
    isTrigger:
      MAP_TRIGGER_LAYEROBJECTS.includes(cell.layerObject1Num) ||
      MAP_TRIGGER_LAYEROBJECTS.includes(cell.layerObject2Num),
    isUnwalkableObject:
      MAP_UNWALKABLE_LAYEROBJECTS.includes(cell.layerObject1Num) ||
      MAP_UNWALKABLE_LAYEROBJECTS.includes(cell.layerObject2Num),
    height: (cell.groundSlope === 1 ? 0 : 0.5) + (cell.groundLevel - 7),
  };
}

/** `true` si `tacticModeRefreshCell` no toca la celda (`MapHandler.as:559-566`). */
export function tacticSkipsCell(cell: CellData): boolean {
  return cell.active !== 1 || TACTIC_SKIP_OBJECT2.has(cell.layerObject2Num);
}

/** `turnTactic` sobre una celda (`Cell.as:173-213`); no muta la entrada. */
function turnTactic(
  cell: CellData,
  id: number,
  width: number,
  subarea: number | null,
  colorful: boolean,
): CellData {
  // `isTrigger` es un getter sobre las capas de antes del cambio (`Cell.as:175`).
  const trigger =
    MAP_TRIGGER_LAYEROBJECTS.includes(cell.layerObject1Num) ||
    MAP_TRIGGER_LAYEROBJECTS.includes(cell.layerObject2Num);
  let object1: number;
  if (cell.lineOfSight !== 1) {
    object1 = tacticGfx(subarea, 0, colorful);
  } else if (cell.movement === 0 || cell.movement === 1) {
    object1 = TACTIC_UNWALKABLE_GFX;
  } else {
    const { x, y } = cellToXY(id, width);
    const even = Math.abs(x) % 2 === Math.abs(y) % 2;
    object1 = tacticGfx(subarea, even ? 1 : 3, colorful);
  }
  let object2 = cell.layerObject2Num;
  if (object2 !== TACTIC_KEEP_OBJECT2) {
    if (cell.lineOfSight !== 1) object2 = tacticObject2(subarea, colorful);
    else if (trigger) object2 = TACTIC_TRIGGER_OBJECT2;
    else object2 = 0;
  }
  return withDerived({
    ...cell,
    layerGroundNum: 0,
    groundSlope: 1,
    layerObject1Rot: 0,
    layerObject1Num: object1,
    layerObject2Num: object2,
  });
}

/**
 * Celdas del mapa en modo táctico (`MapHandler.tacticMode(true)`): cada celda activa y sin
 * objeto 2 4561 o 4562 pasa por `turnTactic` y guarda su copia. El espejo de las capas, la
 * altura de suelo, el movimiento y la línea de visión no cambian. Pura: no muta `map`.
 *
 * Diferencia con el Flash (trampa del sprint): el Flash guarda la copia en
 * `originalsCellsBackup`, compartida con los cambios de celda del servidor, y no la rehace si la
 * celda ya tenía uno (`nPermanentLevel != 0`); aquí la copia es propia del modo táctico y se toma
 * de las celdas vigentes, así que una celda que cambió el servidor vuelve a ese estado al salir.
 */
export function tacticCells(
  map: { width: number; cells: readonly CellData[] },
  subarea: number | null,
  colorful: boolean,
): TacticCells {
  const backup = new Map<number, TacticCellBackup>();
  const cells = map.cells.map((cell, id) => {
    if (tacticSkipsCell(cell)) return cell;
    backup.set(id, {
      layerGroundNum: cell.layerGroundNum,
      groundSlope: cell.groundSlope,
      layerObject1Rot: cell.layerObject1Rot,
      layerObject1Num: cell.layerObject1Num,
      layerObject2Num: cell.layerObject2Num,
    });
    return turnTactic(cell, id, map.width, subarea, colorful);
  });
  return { cells, backup };
}

/**
 * Salida del modo táctico (`MapHandler.tacticMode(false)`, `:568-583`): cada celda con copia
 * recupera suelo, pendiente, rotación y objeto 1, y el objeto 2 salvo si ahora vale 25. El resto
 * de campos (movimiento, línea de visión, actividad) se queda como esté en `cells`. Las celdas
 * sin copia no cambian.
 */
export function restoreTacticCells(
  cells: readonly CellData[],
  backup: ReadonlyMap<number, TacticCellBackup>,
): CellData[] {
  return cells.map((cell, id) => {
    const saved = backup.get(id);
    if (saved === undefined) return cell;
    return withDerived({
      ...cell,
      layerGroundNum: saved.layerGroundNum,
      groundSlope: saved.groundSlope,
      layerObject1Rot: saved.layerObject1Rot,
      layerObject1Num: saved.layerObject1Num,
      layerObject2Num:
        cell.layerObject2Num === TACTIC_KEEP_OBJECT2
          ? cell.layerObject2Num
          : saved.layerObject2Num,
    });
  });
}

/**
 * Fondo del mapa en modo táctico (`MapHandler.as:524-541`): 631 al entrar; al salir, el que
 * tenía, o 632 si no tenía (`0`).
 */
export function tacticBackground(backgroundId: number, on: boolean): number {
  if (on) return TACTIC_BACKGROUND;
  return backgroundId === 0 ? TACTIC_EMPTY_BACKGROUND : backgroundId;
}

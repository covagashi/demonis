/**
 * Constantes de la rejilla y de las capas del mapa (contrato C5, sprint 11).
 * Fuente: `docs/research/04-reglas-cliente.md` §1.1 y §2.4;
 * VERIFICADO-CLIENTE `ank/battlefield/Constants.as:7-25`, `dofus/Constants` (capas).
 */

export const CELL_W = 53;
export const CELL_H = 27;
export const CELL_HALF_W = 26.5;
export const CELL_HALF_H = 13.5;
export const LEVEL_H = 20;
export const HALF_LEVEL_H = 10;
/** 14*53 x 16*27. */
export const DISPLAY_W = 742;
export const DISPLAY_H = 432;
export const DEFAULT_MAP_W = 15;
export const DEFAULT_MAP_H = 17;

/** Alfabeto base 64 de Ankama (`02-game/src/common/CryptManager.java:17-20`). */
export const HASH =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";

/** Capas de objeto que marcan una celda de salida o teletransporte (R §2.4). */
export const MAP_TRIGGER_LAYEROBJECTS: readonly number[] = [1030, 1029, 4088];
/** Capas de objeto que bloquean el paso salvo como destino (R §2.4). */
export const MAP_UNWALKABLE_LAYEROBJECTS: readonly number[] = [7020];

/** Bit de `restrictions` que permite moverse en las 8 direcciones (`LocalPlayer.as:739-742`). */
export const RESTRICTION_ALL_DIRECTIONS = 0x2000;
/** Bit de `restrictions` que impide usar objetos interactivos (`LocalPlayer.as:727-730`). */
export const RESTRICTION_NO_INTERACTIVE = 0x100;
/** Nivel máximo para el criterio `N` (novato) de las skills (`Constants.as`, `NOVICE_LEVEL`). */
export const NOVICE_LEVEL = 5;
/** Mínimo entre dos `SHOWTRIGGERS` (`KeyManager.as:581-595`). */
export const SHOW_TRIGGERS_MIN_DELAY = 800;

/**
 * Esquinas del rombo por pendiente `[izquierda, arriba, derecha, abajo]`; el índice es
 * `groundSlope` (1..15, el 0 queda vacío). VERIFICADO-CLIENTE `Constants.as:18`.
 */
export const CELL_COORD: ReadonlyArray<
  ReadonlyArray<readonly [number, number]>
> = [
  [],
  [
    [-26.5, 0],
    [0, -13.5],
    [26.5, 0],
    [0, 13.5],
  ],
  [
    [-26.5, -20],
    [0, -13.5],
    [26.5, 0],
    [0, 13.5],
  ],
  [
    [-26.5, 0],
    [0, -33.5],
    [26.5, 0],
    [0, 13.5],
  ],
  [
    [-26.5, -20],
    [0, -33.5],
    [26.5, 0],
    [0, 13.5],
  ],
  [
    [-26.5, 0],
    [0, -13.5],
    [26.5, -20],
    [0, 13.5],
  ],
  [
    [-26.5, -20],
    [0, -13.5],
    [26.5, -20],
    [0, 13.5],
  ],
  [
    [-26.5, 0],
    [0, -33.5],
    [26.5, -20],
    [0, 13.5],
  ],
  [
    [-26.5, -20],
    [0, -33.5],
    [26.5, -20],
    [0, 13.5],
  ],
  [
    [-26.5, 0],
    [0, -13.5],
    [26.5, 0],
    [0, -6.5],
  ],
  [
    [-26.5, -20],
    [0, -13.5],
    [26.5, 0],
    [0, -6.5],
  ],
  [
    [-26.5, 0],
    [0, -33.5],
    [26.5, 0],
    [0, -6.5],
  ],
  [
    [-26.5, -20],
    [0, -33.5],
    [26.5, 0],
    [0, -6.5],
  ],
  [
    [-26.5, 0],
    [0, -13.5],
    [26.5, -20],
    [0, -6.5],
  ],
  [
    [-26.5, -20],
    [0, -13.5],
    [26.5, -20],
    [0, -6.5],
  ],
  [
    [-26.5, 0],
    [0, -33.5],
    [26.5, -20],
    [0, -6.5],
  ],
];

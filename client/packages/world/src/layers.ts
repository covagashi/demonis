/**
 * Constantes de capas, profundidad y colocación del mundo (sprint 12, T1). Fuentes: R §1.4 y §5;
 * VERIFICADO-CLIENTE `ank/battlefield/mc/ExternalContainer.as`, `MapHandler.as:282-298,
 * 342-354, 366, 384, 444, 382-419`, `utils/SpriteDepthFinder.as:6-39`, `Constants.as:24-25`,
 * `mc/InteractiveObject.as:18-31`. Semántica en `packages/world/README.md`.
 */

import type { WorldLayerName } from "./types";

/** Contenedores de capa de abajo arriba; profundidad Flash 200..900 en el mismo orden. */
export const LAYER_ORDER: readonly WorldLayerName[] = [
  "ground",
  "object1",
  "grid",
  "zone",
  "select",
  "pointer",
  "object2",
  "overlay",
];

/** Capas recortadas por la máscara del mapa (todas salvo `overlay`). */
export const MASKED_LAYERS: readonly WorldLayerName[] = LAYER_ORDER.filter(
  (l) => l !== "overlay",
);

/** Hueco de `zIndex` por celda en `object2`. */
export const Z_PER_CELL = 100;
/** Objeto de capa 2 de la celda: `cell * 100 + 0`. */
export const Z_OBJECT2 = 0;
/** Objeto externo de la celda (sprint 24): `cell * 100 + 1`. */
export const Z_EXTERNAL = 1;
/** Primer actor de la celda: `cell * 100 + 30 + k`, `k` = primer hueco libre (sprint 13). */
export const Z_FIRST_SPRITE = 30;
/**
 * Actores por celda: `k` en `0..99`, como el Flash (`MAX_SPRITES_ON_CELL`). Con más de 70 en una
 * celda el `zIndex` invade el de la celda siguiente, igual que en el original.
 */
export const MAX_SPRITES_ON_CELL = 100;
/** Actores en vista fantasma: encima de todo el mapa (sprint 13). */
export const Z_GHOST = 100_000;
/**
 * Mapas modernos de Demonis (sprint 29, T13): el sol `i` de `suns` va a profundidad
 * `100000 + i` en `Object2` y el primer plano a `1000000` (`loader.swf`, `build` sustituido,
 * offsets `0x061b` y `0x069b`): encima de objetos y actores.
 */
export const Z_MODERN_SUN = 100_000;
export const Z_MODERN_FOREGROUND = 1_000_000;

/**
 * Sprint 34 (T2, README §20): color plano del fondo del modo táctico. El fondo 631 del Flash no
 * existe en las bibliotecas de suelos del retrocliente (`ground.swf`, `g1.swf`, `g2.swf`): el
 * Flash no dibuja nada y se ve el fondo del escenario, que en este cliente es negro.
 */
export const TACTIC_BACKGROUND_COLOR = 0x000000;
/**
 * Sprint 34 (T2): color plano de una baldosa táctica cuyo id no está en `tiles.json` (85
 * subáreas no tienen las suyas con «ColorfulTactic»), por tipo de `getTacticGfx` (último dígito
 * del id): 0 obstáculo, 1 y 3 caminable en damero.
 */
export const TACTIC_FALLBACK_COLORS: Readonly<Record<0 | 1 | 3, number>> = {
  0: 0x3c3c3c,
  1: 0x9a9a9a,
  3: 0x7a7a7a,
};

export function object2ZIndex(cellId: number): number {
  return cellId * Z_PER_CELL + Z_OBJECT2;
}

export function externalZIndex(cellId: number): number {
  return cellId * Z_PER_CELL + Z_EXTERNAL;
}

export function spriteZIndex(cellId: number, k: number): number {
  return cellId * Z_PER_CELL + Z_FIRST_SPRITE + k;
}

/** Escala de suelo y capa 1 con rotación impar (90 o 270 grados): `_xscale 51.85`, `_yscale 192.86`. */
export const ODD_ROTATION_SCALE_X = 0.5185;
export const ODD_ROTATION_SCALE_Y = 1.9286;

/** Rejilla: blanco con alfa 30 % (`GRID_COLOR`, `GRID_ALPHA`). */
export const GRID_COLOR = 0xffffff;
export const GRID_ALPHA = 0.3;

/**
 * Hover de un objeto de capa 2 interactivo: multiplicador 0.6 y suma +80 en R, G y B. Matriz de
 * `ColorMatrixFilter` de Pixi v8 (la quinta columna va normalizada a 0..1).
 */
export const HOVER_MULTIPLIER = 0.6;
export const HOVER_OFFSET = 80 / 255;
// biome-ignore format: matriz 4x5 por filas
export const HOVER_COLOR_MATRIX: readonly number[] = [
  HOVER_MULTIPLIER, 0, 0, 0, HOVER_OFFSET,
  0, HOVER_MULTIPLIER, 0, 0, HOVER_OFFSET,
  0, 0, HOVER_MULTIPLIER, 0, HOVER_OFFSET,
  0, 0, 0, 1, 0,
];

/** Animaciones de suelos y objetos: `frame = floor(t_ms * 60 / 1000) % frames + 1`. */
export const TILE_FPS = 60;

/** Recursos de Frigost que no se dibujan y solo tienen área de clic (`MapHandler.as:382-419`). */
export const FRIGOST_RESOURCE_GFX: ReadonlySet<number> = new Set([
  7536, 7558, 7559, 7560, 7561, 7562,
]);
/** Área de clic de esos recursos, en coordenadas locales del objeto: x en [-27, 27], y en [-42, 7]. */
export const FRIGOST_HIT_RECT = {
  x: -27,
  y: -42,
  width: 54,
  height: 49,
} as const;
/**
 * Objeto con área de clic manual: el Flash no dibuja el símbolo (el zaap ya va pintado en el fondo
 * de Frigost) y crea un clip vacío con el polígono `MANUAL_HIT_POLYGON` (`MapHandler.as:405-419`).
 * Corrección de T5 sobre T1, que lo dibujaba con `FRIGOST_HIT_RECT`.
 */
export const MANUAL_HIT_OBJECT = {
  mapId: 20605,
  cellId: 239,
  gfxId: 7000,
} as const;
/** Vértices `[x0, y0, x1, y1, ...]` del área de `MANUAL_HIT_OBJECT`, coordenadas locales. */
export const MANUAL_HIT_POLYGON: readonly number[] = [
  -31, -66, 1, -61, 34, -34, 37, 1, -16, -12,
];

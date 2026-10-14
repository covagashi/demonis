/**
 * Reglas de colocación de cada pieza del mapa (sprint 12, T5), sin Pixi: qué textura toca a cada
 * suelo y objeto, con qué rotación, escala y espejo, y qué frame e interactividad tiene cada objeto
 * de capa 2. Semántica en `packages/world/README.md` §4 («Valores efectivos») y §5. Fuente:
 * VERIFICADO-CLIENTE `ank/battlefield/MapHandler.as:253-470` (colocación) y `:798-834`
 * (`setObject2Frame`).
 */

import type { TileInfo } from "@dc/assets-runtime";
import type { WorldMapModel } from "@dc/game-core";
import type { CellData } from "@dc/game-core/rules";

import { ODD_ROTATION_SCALE_X, ODD_ROTATION_SCALE_Y } from "../layers";
import { variantIndex } from "../variant";

export type PieceLayer = "ground" | "object1" | "object2";

/** Índice 1-based que se pide a `TileLibrary.texture` y si la pieza se anima. */
export interface PieceFrame {
  index: number;
  animated: boolean;
}

export interface PieceTransform {
  rotation: number;
  scaleX: number;
  scaleY: number;
}

export function isAnimatedKind(info: TileInfo): boolean {
  return info.kind === "anim_loop" || info.kind === "anim_child";
}

function isRandomKind(info: TileInfo): boolean {
  return info.kind === "random_variant" || info.kind === "random_child";
}

/** El contenido visible vive en un clip hijo: `gotoAndStop` del padre no le afecta. */
function isChildKind(info: TileInfo): boolean {
  return info.kind === "random_child" || info.kind === "anim_child";
}

function capped(frame: number, frames: number): number {
  return Math.max(1, Math.min(Math.trunc(frame), frames));
}

/** Frame por defecto (sin `gotoAndStop`): 1, la variante o el bucle animado. */
function defaultFrame(
  info: TileInfo,
  mapId: number,
  cellId: number,
  layer: PieceLayer,
): PieceFrame {
  if (isRandomKind(info)) {
    return {
      index: variantIndex(mapId, cellId, layer, info.variants ?? info.frames),
      animated: false,
    };
  }
  return { index: 1, animated: isAnimatedKind(info) && info.frames > 1 };
}

/**
 * Suelo: con pendiente (`groundSlope != 1`) el Flash hace `gotoAndStop(groundSlope)` sea cual sea
 * la clase, acotado a `frames`; en llano, el frame por defecto.
 */
export function groundFrame(
  info: TileInfo,
  mapId: number,
  cellId: number,
  cell: Pick<CellData, "groundSlope">,
): PieceFrame {
  if (cell.groundSlope !== 1) {
    return { index: capped(cell.groundSlope, info.frames), animated: false };
  }
  return defaultFrame(info, mapId, cellId, "ground");
}

export function object1Frame(
  info: TileInfo,
  mapId: number,
  cellId: number,
): PieceFrame {
  return defaultFrame(info, mapId, cellId, "object1");
}

/**
 * Objeto de capa 2. Sin `GDF` para la celda, el frame por defecto. Con `GDF`, el Flash hace
 * `gotoAndStop(frame)` sobre el clip del objeto (`MapHandler.as:798-834`): en las clases sin hijo
 * (`static`, `stop_multi`, `random_variant`, `anim_loop`, `procedural`) fija ese frame, acotado a
 * `frames`, y deja de animar; en las de hijo (`random_child`, `anim_child`) no cambia lo que se ve.
 */
export function object2Frame(
  info: TileInfo,
  mapId: number,
  cellId: number,
  gdfFrame: number | undefined,
): PieceFrame {
  if (gdfFrame === undefined || isChildKind(info)) {
    return defaultFrame(info, mapId, cellId, "object2");
  }
  return { index: capped(gdfFrame, info.frames), animated: false };
}

function rotated(rot: number, flip: number, slope: number): PieceTransform {
  const t: PieceTransform = { rotation: 0, scaleX: 1, scaleY: 1 };
  if (slope === 1 && rot !== 0) {
    t.rotation = (rot * Math.PI) / 2;
    // `_rotation % 180` distinto de 0: 90 o 270 grados.
    if (rot % 2 !== 0) {
      t.scaleX = ODD_ROTATION_SCALE_X;
      t.scaleY = ODD_ROTATION_SCALE_Y;
    }
  }
  if (flip !== 0) t.scaleX *= -1;
  return t;
}

export function groundTransform(
  cell: Pick<CellData, "groundSlope" | "layerGroundRot" | "layerGroundFlip">,
): PieceTransform {
  return rotated(cell.layerGroundRot, cell.layerGroundFlip, cell.groundSlope);
}

export function object1Transform(
  cell: Pick<CellData, "groundSlope" | "layerObject1Rot" | "layerObject1Flip">,
): PieceTransform {
  return rotated(cell.layerObject1Rot, cell.layerObject1Flip, cell.groundSlope);
}

export function object2Transform(
  cell: Pick<CellData, "layerObject2Flip">,
): PieceTransform {
  return {
    rotation: 0,
    scaleX: cell.layerObject2Flip !== 0 ? -1 : 1,
    scaleY: 1,
  };
}

/** Frame efectivo del objeto de capa 2 (README §4): `objectFrames.get(c) ?? 1`. */
export function effectiveFrame(map: WorldMapModel, cellId: number): number {
  return map.objectFrames.get(cellId) ?? 1;
}

/** Interactividad efectiva (README §4): `GDF` o, sin entrada, el bit de la celda. */
export function effectiveInteractive(
  map: WorldMapModel,
  cellId: number,
): boolean {
  return (
    map.objectInteractive.get(cellId) ??
    map.cells[cellId]?.layerObject2Interactive === 1
  );
}

export interface HitRect {
  kind: "rect";
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface HitPolygon {
  kind: "polygon";
  /** `[x0, y0, x1, y1, ...]` */
  points: readonly number[];
}

export type HitShape = HitRect | HitPolygon;

/** Área de clic de un objeto de biblioteca (README §10): la caja del frame 1. */
export function tileHitRect(info: TileInfo): HitRect {
  return {
    kind: "rect",
    x: -info.originPx[0],
    y: -info.originPx[1],
    width: info.sizePx[0],
    height: info.sizePx[1],
  };
}

/** Punto dentro de la forma (bordes incluidos; polígono por par-impar). */
export function hitContains(shape: HitShape, x: number, y: number): boolean {
  if (shape.kind === "rect") {
    return (
      x >= shape.x &&
      x <= shape.x + shape.width &&
      y >= shape.y &&
      y <= shape.y + shape.height
    );
  }
  const p = shape.points;
  let inside = false;
  const n = p.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = p[2 * i] as number;
    const yi = p[2 * i + 1] as number;
    const xj = p[2 * j] as number;
    const yj = p[2 * j + 1] as number;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

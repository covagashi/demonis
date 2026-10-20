import { CANVAS_HEIGHT, CANVAS_WIDTH } from "../../scale";

/** Alto de la cabecera de la ventana (maqueta v9, `.gw-h`). */
export const WINDOW_HEADER_HEIGHT = 38;
/** Parte de la cabecera que siempre queda dentro del lienzo al arrastrar. */
export const WINDOW_MIN_VISIBLE = 40;

export interface Point {
  x: number;
  y: number;
}

/**
 * Recorta la esquina superior izquierda de una ventana para que la cabecera no salga del lienzo:
 * arriba nunca sale, abajo queda la cabecera entera y a los lados al menos 40 unidades.
 */
export function clampWindowPosition(
  pos: Point,
  width: number,
  canvas: { width: number; height: number } = {
    width: CANVAS_WIDTH,
    height: CANVAS_HEIGHT,
  },
): Point {
  const minX = WINDOW_MIN_VISIBLE - width;
  const maxX = canvas.width - WINDOW_MIN_VISIBLE;
  const maxY = canvas.height - WINDOW_HEADER_HEIGHT;
  return {
    x: Math.round(Math.min(maxX, Math.max(minX, pos.x))),
    y: Math.round(Math.min(maxY, Math.max(0, pos.y))),
  };
}

/** Posición centrada en el lienzo. */
export function centeredPosition(
  width: number,
  height: number,
  canvas: { width: number; height: number } = {
    width: CANVAS_WIDTH,
    height: CANVAS_HEIGHT,
  },
): Point {
  return {
    x: Math.round((canvas.width - width) / 2),
    y: Math.round(Math.max(0, (canvas.height - height) / 2)),
  };
}

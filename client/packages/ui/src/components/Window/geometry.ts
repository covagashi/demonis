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

/**
 * Sprint 54 (HUD flotante): franjas que las ventanas no tapan al abrirse ni al arrastrarse, la
 * columna de botones de la derecha y la barra de hechizos de abajo (`docs/hud-v16.md` §5). El
 * retrato de arriba a la izquierda sí puede quedar debajo: las ventanas de ese lado (Ficha) ya
 * muestran sus datos.
 */
export const HUD_SAFE_RIGHT = 76;
export const HUD_SAFE_BOTTOM = 86;

/**
 * Coloca la ventana dentro de la zona segura del lienzo (sin las franjas `HUD_SAFE_*`). Si la
 * ventana es más grande que la zona, se pega arriba a la izquierda. `height` 0 = alto desconocido.
 */
export function fitWindowPosition(
  pos: Point,
  width: number,
  height = 0,
  canvas: { width: number; height: number } = {
    width: CANVAS_WIDTH,
    height: CANVAS_HEIGHT,
  },
): Point {
  const maxX = Math.max(0, canvas.width - HUD_SAFE_RIGHT - width);
  const maxY = Math.max(0, canvas.height - HUD_SAFE_BOTTOM - height);
  return {
    x: Math.round(Math.min(maxX, Math.max(0, pos.x))),
    y: Math.round(Math.min(maxY, Math.max(0, pos.y))),
  };
}

/**
 * Posición al arrastrar: como `clampWindowPosition` por la izquierda (puede salir del lienzo dejando
 * 40 unidades de cabecera), pero sin entrar en la columna de la derecha ni en la barra de abajo.
 */
export function dragWindowPosition(
  pos: Point,
  width: number,
  height = 0,
  canvas: { width: number; height: number } = {
    width: CANVAS_WIDTH,
    height: CANVAS_HEIGHT,
  },
): Point {
  const minX = WINDOW_MIN_VISIBLE - width;
  const maxX = Math.max(minX, canvas.width - HUD_SAFE_RIGHT - width);
  const maxY = Math.max(
    0,
    canvas.height - HUD_SAFE_BOTTOM - Math.max(height, WINDOW_HEADER_HEIGHT),
  );
  return {
    x: Math.round(Math.min(maxX, Math.max(minX, pos.x))),
    y: Math.round(Math.min(maxY, Math.max(0, pos.y))),
  };
}

/**
 * Cámara del mundo (sprint 12, T6): encuadre del cliente Flash, ajuste al lienzo, zoom de usuario
 * y paneo limitado. Aritmética pura, sin Pixi ni DOM. Fuentes: VERIFICADO-CLIENTE
 * `ank/battlefield/mc/Container.as:68-180` (`applyMask`, `center`, `getZoomFactor`); semántica en
 * `packages/world/README.md` §2 y §11.
 *
 * Cadena de espacios (px CSS del lienzo a la izquierda):
 * `lienzo = stageOrigin + pan + (clientOffset + mapa * clientZoom) * fitScale * zoom`.
 */

import { CELL_H, CELL_W, DISPLAY_H, DISPLAY_W } from "@dc/game-core/rules";

/** Escenario de referencia del cliente Flash (`screenWidth` x `screenHeight`). */
export const STAGE_W = DISPLAY_W;
export const STAGE_H = DISPLAY_H;
/** Mapa estándar: hasta este tamaño el Flash no escala (`DEFAULT_MAP_WIDTH`, `DEFAULT_MAP_HEIGHT`). */
export const DEFAULT_MAP_WIDTH = 15;
export const DEFAULT_MAP_HEIGHT = 17;

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 3;
/** Prueba de continuidad (`map/neighbors.ts`): con vecinos se puede alejar hasta aquí. */
export const NEIGHBORHOOD_ZOOM_MIN = 0.35;
/** Factor por muesca de rueda. */
export const WHEEL_STEP = 1.1;

export interface ClientFrame {
  offsetX: number;
  offsetY: number;
  zoom: number;
}

export interface StageFit {
  scale: number;
  originX: number;
  originY: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Tamaño de la máscara del mapa en px de Flash: `((w-1)*53, (h-1)*27)` (`applyMask`). */
export function maskSize(width: number, height: number): [number, number] {
  return [(width - 1) * CELL_W, (height - 1) * CELL_H];
}

/**
 * Encuadre del contenedor del mapa dentro del escenario 742x432 (`adjusteMap` = `zoomMap` y
 * luego `center`): zoom 1 si `w <= 15` o `h <= 17`; si no, por el ancho cuando `h > w` y por el
 * alto en otro caso. El centrado usa el tamaño ya escalado.
 */
export function clientFrame(width: number, height: number): ClientFrame {
  let zoom = 1;
  if (width > DEFAULT_MAP_WIDTH && height > DEFAULT_MAP_HEIGHT) {
    zoom =
      height > width
        ? STAGE_W / (CELL_W * (width - 1))
        : STAGE_H / (CELL_H * (height - 1));
  }
  const [mw, mh] = maskSize(width, height);
  return {
    offsetX: (STAGE_W - mw * zoom) / 2,
    offsetY: (STAGE_H - mh * zoom) / 2,
    zoom,
  };
}

/** Rectángulo de una máscara en el espacio del mapa. */
export interface FrameBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Encuadre de un mapa moderno de Demonis (sprint 29, T13; `DemonisModernRecette`, bloque 3617 del
 * loader): `getZoomFactor = min(100 * screenHeight / alto, 100 * screenWidth / ancho, 100)` del
 * rectángulo `bounds`, y `center` lo centra en el escenario.
 */
export function boundsFrame(b: FrameBounds): ClientFrame {
  const w = b.right - b.left;
  const h = b.bottom - b.top;
  const zoom = Math.min(STAGE_H / h, STAGE_W / w, 1);
  return {
    offsetX: (STAGE_W - w * zoom) / 2 - b.left * zoom,
    offsetY: (STAGE_H - h * zoom) / 2 - b.top * zoom,
    zoom,
  };
}

/** Escenario ajustado y centrado en un lienzo de `W x H` px CSS. */
export function fitStage(viewW: number, viewH: number): StageFit {
  const scale = Math.min(viewW / STAGE_W, viewH / STAGE_H);
  return {
    scale,
    originX: (viewW - STAGE_W * scale) / 2,
    originY: (viewH - STAGE_H * scale) / 2,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Quita el ruido de coma flotante (y el `-0`) alrededor de cero. */
function snap(v: number): number {
  return Math.abs(v) < 1e-9 ? 0 : v;
}

/**
 * Estado de la cámara de un `WorldView`. Sin mapa (`setMap` no llamado) se comporta como un mapa
 * de 15x17.
 */
export class Camera {
  zoom = 1;
  panX = 0;
  panY = 0;
  private viewW: number;
  private viewH: number;
  private fit: StageFit;
  private frame: ClientFrame = clientFrame(
    DEFAULT_MAP_WIDTH,
    DEFAULT_MAP_HEIGHT,
  );
  private mask: [number, number] = maskSize(
    DEFAULT_MAP_WIDTH,
    DEFAULT_MAP_HEIGHT,
  );
  /** Esquina superior izquierda de la máscara en el espacio del mapa (`(0, 0)` salvo T13). */
  private maskOrigin: [number, number] = [0, 0];
  private minZoom = ZOOM_MIN;

  constructor(viewW: number, viewH: number) {
    this.viewW = viewW;
    this.viewH = viewH;
    this.fit = fitStage(viewW, viewH);
  }

  /** Mapa nuevo: encuadre del Flash y vuelta a zoom 1 sin paneo (README §11). */
  setMap(width: number, height: number): void {
    this.frame = clientFrame(width, height);
    this.mask = maskSize(width, height);
    this.maskOrigin = [0, 0];
    this.minZoom = ZOOM_MIN;
    this.reset();
  }

  /**
   * Prueba de continuidad (`map/neighbors.ts`): el paneo llega a un mapa más por cada lado y el
   * zoom baja hasta `NEIGHBORHOOD_ZOOM_MIN`. Se llama tras `setMap`, que lo deshace.
   */
  setNeighborhood(): void {
    const [w, h] = this.mask;
    this.maskOrigin = [this.maskOrigin[0] - w, this.maskOrigin[1] - h];
    this.mask = [3 * w, 3 * h];
    this.minZoom = NEIGHBORHOOD_ZOOM_MIN;
    this.clampPan();
  }

  /**
   * Mapa moderno de Demonis (sprint 29, T13): máscara y encuadre del rectángulo `bounds` del
   * loader (`boundsFrame`). Vuelve a zoom 1 sin paneo.
   */
  setMaskBounds(b: FrameBounds): void {
    this.frame = boundsFrame(b);
    this.mask = [b.right - b.left, b.bottom - b.top];
    this.maskOrigin = [b.left, b.top];
    this.minZoom = ZOOM_MIN;
    this.reset();
  }

  /** Lienzo redimensionado: conserva zoom y paneo y vuelve a limitar. */
  resize(viewW: number, viewH: number): void {
    this.viewW = viewW;
    this.viewH = viewH;
    this.fit = fitStage(viewW, viewH);
    this.clampPan();
  }

  reset(): void {
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.clampPan();
  }

  get viewWidth(): number {
    return this.viewW;
  }

  get viewHeight(): number {
    return this.viewH;
  }

  get clientFrame(): Readonly<ClientFrame> {
    return this.frame;
  }

  /** Escala total del escenario: `fitScale * zoom`. */
  get stageScale(): number {
    return this.fit.scale * this.zoom;
  }

  /** Posición del escenario en el lienzo: `stageOrigin + pan`. */
  get stageX(): number {
    return this.fit.originX + this.panX;
  }

  get stageY(): number {
    return this.fit.originY + this.panY;
  }

  /** Escala de px de Flash del mapa a px CSS. */
  get mapScale(): number {
    return this.stageScale * this.frame.zoom;
  }

  mapToScreen(x: number, y: number): { x: number; y: number } {
    const s = this.stageScale;
    return {
      x: this.stageX + (this.frame.offsetX + x * this.frame.zoom) * s,
      y: this.stageY + (this.frame.offsetY + y * this.frame.zoom) * s,
    };
  }

  screenToMap(x: number, y: number): { x: number; y: number } {
    const s = this.stageScale;
    return {
      x: ((x - this.stageX) / s - this.frame.offsetX) / this.frame.zoom,
      y: ((y - this.stageY) / s - this.frame.offsetY) / this.frame.zoom,
    };
  }

  /** Rectángulo de la máscara del mapa en px CSS del lienzo. */
  maskRect(): Rect {
    const tl = this.mapToScreen(this.maskOrigin[0], this.maskOrigin[1]);
    const k = this.mapScale;
    return {
      x: tl.x,
      y: tl.y,
      width: this.mask[0] * k,
      height: this.mask[1] * k,
    };
  }

  /** Zoom `z` (recortado al mínimo vigente y 3) dejando quieto el punto del lienzo `(cx, cy)`. */
  zoomAt(cx: number, cy: number, z: number): void {
    const next = clamp(z, this.minZoom, ZOOM_MAX);
    const ratio = next / this.zoom;
    // pan' = c - stageOrigin - (c - stageOrigin - pan) * zoom' / zoom
    this.panX = cx - this.fit.originX - (cx - this.stageX) * ratio;
    this.panY = cy - this.fit.originY - (cy - this.stageY) * ratio;
    this.zoom = next;
    this.clampPan();
  }

  /** `notches` muescas de rueda hacia arriba (positivo acerca), ancladas en el cursor. */
  wheel(cx: number, cy: number, notches: number): void {
    this.zoomAt(cx, cy, this.zoom * WHEEL_STEP ** notches);
  }

  /** Zoom anclado en el centro del lienzo. */
  setZoom(z: number): void {
    this.zoomAt(this.viewW / 2, this.viewH / 2, z);
  }

  panBy(dx: number, dy: number): void {
    this.panX += dx;
    this.panY += dy;
    this.clampPan();
  }

  /**
   * Por eje: si la máscara mide al menos el lienzo, no deja huecos; si mide menos, se centra.
   */
  private clampPan(): void {
    const k = this.mapScale;
    const s = this.stageScale;
    const axis = (
      view: number,
      length: number,
      origin: number,
      offset: number,
      pan: number,
    ): number => {
      // borde = origin + pan + offset * s
      const base = origin + offset * s;
      if (length >= view) return snap(clamp(pan, view - length - base, -base));
      return snap((view - length) / 2 - base);
    };
    this.panX = axis(
      this.viewW,
      this.mask[0] * k,
      this.fit.originX,
      this.frame.offsetX + this.maskOrigin[0] * this.frame.zoom,
      this.panX,
    );
    this.panY = axis(
      this.viewH,
      this.mask[1] * k,
      this.fit.originY,
      this.frame.offsetY + this.maskOrigin[1] * this.frame.zoom,
      this.panY,
    );
  }
}

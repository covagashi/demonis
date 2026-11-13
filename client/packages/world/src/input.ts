/**
 * Entrada de ratón y teclado del mundo (sprint 12, T6), sin DOM: `WorldView` traduce los eventos
 * del lienzo a estas llamadas. Reglas en `packages/world/README.md` §10 y §11: clic = soltar el
 * mismo botón con menos de 4 px de recorrido; `objectClick` gana a `cellClick`; el central y
 * `Espacio` + izquierdo panean; doble clic central restablece la cámara; `cellHover` solo al
 * cambiar de celda. Sprint 18: soltar el izquierdo tras arrastrar (sin paneo) emite `dragDrop`
 * si la celda de destino es otra (colocación, `docs/fight-ui.md` §2).
 *
 * Sprint 55 (T2): con `pointerType` `touch` o `pen` (Pointer Events, iguales en Chromium, Firefox y
 * Safari) tocar es el clic izquierdo con 10 px de tolerancia; mantener pulsado 500 ms sin salir de
 * ella es el clic derecho (se emite al cumplirse el plazo, con `touchHold` para el aro) y deja el
 * hover en el punto pulsado hasta soltar; dos dedos panean y hacen zoom con la cámara (el paneo lo
 * limita `Camera`: un mapa que cabe no se mueve). El dedo no deja hover. El ratón no cambia.
 */

import type { Camera } from "./camera";
import type { WorldEdgeDir, WorldEvent, WorldEventName } from "./types";

/** Recorrido máximo (px CSS) entre `pointerdown` y `pointerup` para que cuente como clic. */
export const CLICK_SLOP_PX = 4;
/** Ventana del doble clic central. */
export const DOUBLE_CLICK_MS = 400;
/** px de rueda por muesca (`WheelEvent.deltaMode = 0`); líneas por muesca con `deltaMode = 1`. */
export const WHEEL_PX_PER_NOTCH = 100;
export const WHEEL_LINES_PER_NOTCH = 3;
/** Sprint 55 (T2): plazo de la pulsación larga (el clic derecho táctil). */
export const LONG_PRESS_MS = 500;
/** Sprint 55 (T2): recorrido máximo (px CSS) de un dedo para que cuente como toque o pulsación. */
export const TOUCH_SLOP_PX = 10;

export interface PointerSample {
  /** px CSS relativos al lienzo. */
  x: number;
  y: number;
  /** `PointerEvent.button`: 0 izquierdo, 1 central, 2 derecho. */
  button: number;
  shift: boolean;
  ctrl: boolean;
  /** ms (`event.timeStamp`). */
  time: number;
  /** `PointerEvent.pointerId` (sprint 55): distingue los dedos. */
  pointerId?: number;
  /** `PointerEvent.pointerType` (sprint 55); ausente = ratón. */
  pointerType?: string;
}

/** Dedo o lápiz: sin hover ni botón derecho, con gestos (sprint 55, T2). */
export function isTouchSample(p: Pick<PointerSample, "pointerType">): boolean {
  return p.pointerType === "touch" || p.pointerType === "pen";
}

interface TouchPress {
  id: number;
  startX: number;
  startY: number;
  shift: boolean;
  ctrl: boolean;
  time: number;
  moved: boolean;
  /** Ya se cumplió la pulsación larga (clic derecho emitido). */
  fired: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  from: { cellId: number | null; actorId: number | null } | null;
}

/**
 * Gesto de dos dedos: punto medio de la última muestra (el paneo es incremental) y distancia y zoom
 * al empezar (el zoom es `zoom0 * dist / dist0`, así el tope de `[1, 3]` no se acumula).
 */
interface Pinch {
  cx: number;
  cy: number;
  dist0: number;
  zoom0: number;
}

/** Lo que hay bajo un punto del lienzo. */
export interface PickResult {
  /** Espacio del mapa (px de Flash). */
  world: { x: number; y: number };
  /** `null` fuera de la máscara o sin escena. */
  cellId: number | null;
  /** Objeto de capa 2 interactivo bajo el punto (dentro de la máscara). */
  object: { cellId: number; gfxId: number } | null;
  /**
   * Actor bajo el punto (dentro de la máscara; el padre si es un seguidor), sprint 13. Ausente o
   * `null` si no hay ninguno.
   */
  actorId?: number | null;
  /**
   * Barra de borde o sol bajo el punto (sprint 29, T8): gana a actores, objetos y celdas en el
   * clic y en el hover. Ausente o `null` si no hay ninguno.
   */
  edge?: WorldEdgeDir | null;
}

export interface InputHost {
  readonly camera: Camera;
  pick(x: number, y: number): PickResult;
  /** Hover del objeto interactivo de esa celda (o ninguno). */
  setHoverObject(cellId: number | null): void;
  /** Actor bajo el puntero (etiqueta visible), o ninguno (sprint 13). */
  setHoverActor?(actorId: number | null): void;
  /** Barra de borde bajo el puntero (sprint 29, T8), o ninguna. */
  setHoverEdge?(dir: WorldEdgeDir | null): void;
  emit(name: WorldEventName, e: WorldEvent): void;
  /** La cámara cambió: hay que volver a aplicar su matriz. */
  cameraChanged(): void;
  setCursor(cursor: "default" | "pointer" | "grab" | "grabbing"): void;
}

interface Press {
  button: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  panning: boolean;
  moved: boolean;
  /** Celda y actor bajo el puntero al pulsar (izquierdo sin paneo); `null` si no aplica. */
  from: { cellId: number | null; actorId: number | null } | null;
}

export class WorldInput {
  private readonly host: InputHost;
  private press: Press | null = null;
  private space = false;
  private lastHoverCell: number | null = null;
  private lastHoverActor: number | null = null;
  private lastHoverObject: number | null = null;
  private pointer: {
    x: number;
    y: number;
    shift: boolean;
    ctrl: boolean;
  } | null = null;
  private lastMiddle: { x: number; y: number; time: number } | null = null;
  /** Sprint 55: dedos sobre el lienzo, por `pointerId`. */
  private readonly touches = new Map<number, { x: number; y: number }>();
  private touchPress: TouchPress | null = null;
  private pinch: Pinch | null = null;
  /** Hubo dos dedos: hasta levantarlos todos no hay toques. */
  private touchLocked = false;
  /** Hover sujeto por la pulsación larga (el punto pulsado). */
  private touchHover = false;

  constructor(host: InputHost) {
    this.host = host;
  }

  pointerDown(p: PointerSample): void {
    if (isTouchSample(p)) {
      this.touchDown(p);
      return;
    }
    this.pointer = { x: p.x, y: p.y, shift: p.shift, ctrl: p.ctrl };
    if (p.button === 1) {
      const prev = this.lastMiddle;
      if (
        prev !== null &&
        p.time - prev.time <= DOUBLE_CLICK_MS &&
        Math.hypot(p.x - prev.x, p.y - prev.y) < CLICK_SLOP_PX
      ) {
        this.lastMiddle = null;
        this.host.camera.reset();
        this.host.cameraChanged();
        this.refreshHover();
      } else {
        this.lastMiddle = { x: p.x, y: p.y, time: p.time };
      }
    }
    if (this.press !== null) return;
    const panning = p.button === 1 || (p.button === 0 && this.space);
    const start = p.button === 0 && !panning ? this.host.pick(p.x, p.y) : null;
    this.press = {
      button: p.button,
      startX: p.x,
      startY: p.y,
      lastX: p.x,
      lastY: p.y,
      panning,
      moved: false,
      from:
        start === null
          ? null
          : { cellId: start.cellId, actorId: start.actorId ?? null },
    };
    if (panning) this.host.setCursor("grabbing");
  }

  pointerMove(p: PointerSample): void {
    if (isTouchSample(p)) {
      this.touchMove(p);
      return;
    }
    this.pointer = { x: p.x, y: p.y, shift: p.shift, ctrl: p.ctrl };
    const press = this.press;
    if (press !== null) {
      if (Math.hypot(p.x - press.startX, p.y - press.startY) >= CLICK_SLOP_PX) {
        press.moved = true;
      }
      if (press.panning) {
        this.host.camera.panBy(p.x - press.lastX, p.y - press.lastY);
        this.host.cameraChanged();
      }
      press.lastX = p.x;
      press.lastY = p.y;
    }
    this.refreshHover();
  }

  pointerUp(p: PointerSample): void {
    if (isTouchSample(p)) {
      this.touchUp(p);
      return;
    }
    this.pointer = { x: p.x, y: p.y, shift: p.shift, ctrl: p.ctrl };
    const press = this.press;
    if (press === null || press.button !== p.button) return;
    this.press = null;
    const moved =
      press.moved ||
      Math.hypot(p.x - press.startX, p.y - press.startY) >= CLICK_SLOP_PX;
    if (!press.panning && !moved && (p.button === 0 || p.button === 2)) {
      this.click(p);
    } else if (!press.panning && moved && press.from !== null) {
      this.drop(p, press.from);
    }
    this.refreshHover();
  }

  /** El puntero sale del lienzo (sin captura): hover a `null`. Un dedo no tenía hover. */
  pointerLeave(touch = false): void {
    if (touch) return;
    this.pointer = null;
    if (this.press === null) this.refreshHover();
  }

  /** Arrastre cancelado (pérdida de captura, ventana sin foco). */
  cancel(): void {
    this.press = null;
    this.space = false;
    this.touches.clear();
    this.pinch = null;
    this.touchLocked = false;
    this.endTouchPress();
    this.refreshHover();
  }

  /** `deltaY` y `deltaMode` de `WheelEvent`; hacia arriba (negativo) acerca. */
  wheel(x: number, y: number, deltaY: number, deltaMode: number): void {
    if (deltaY === 0) return;
    const per =
      deltaMode === 1
        ? WHEEL_LINES_PER_NOTCH
        : deltaMode === 2
          ? 1
          : WHEEL_PX_PER_NOTCH;
    this.host.camera.wheel(x, y, -deltaY / per);
    this.host.cameraChanged();
    this.refreshHover();
  }

  /** `Espacio` habilita el paneo con el izquierdo; se ignora si se escribe en un campo. */
  keyDown(code: string, editableTarget: boolean): void {
    if (code === "Space" && !editableTarget) this.space = true;
  }

  keyUp(code: string): void {
    if (code === "Space") this.space = false;
  }

  /**
   * Vuelve a mirar qué hay bajo el puntero (tras mover la cámara o cambiar la escena) y emite
   * `cellHover` si cambió la celda.
   */
  refreshHover(): void {
    const ptr = this.pointer;
    const pick = ptr === null ? null : this.host.pick(ptr.x, ptr.y);
    const cellId = pick?.cellId ?? null;
    const panning = this.press?.panning === true;
    // Sprint 29: la barra de borde gana a todo (está dibujada encima de los actores).
    const edge = panning ? null : (pick?.edge ?? null);
    const actorId = panning || edge !== null ? null : (pick?.actorId ?? null);
    // README §15.10: el actor gana al objeto, también en el hover.
    this.host.setHoverObject(
      panning || edge !== null || actorId !== null
        ? null
        : (pick?.object?.cellId ?? null),
    );
    this.host.setHoverActor?.(actorId);
    this.host.setHoverEdge?.(edge);
    if (panning) this.host.setCursor("grabbing");
    else if (edge !== null || actorId !== null || pick?.object != null) {
      this.host.setCursor("pointer");
    } else this.host.setCursor(this.space ? "grab" : "default");
    if (actorId !== this.lastHoverActor) {
      this.lastHoverActor = actorId;
      this.host.emit("actorHover", {
        cellId,
        ...(actorId === null ? {} : { actorId }),
        button: 0,
        shift: ptr?.shift ?? false,
        ctrl: ptr?.ctrl ?? false,
        screen: { x: ptr?.x ?? 0, y: ptr?.y ?? 0 },
        world: pick?.world ?? { x: 0, y: 0 },
      });
    }
    const objectCell =
      panning || edge !== null || actorId !== null
        ? null
        : (pick?.object?.cellId ?? null);
    if (objectCell !== this.lastHoverObject) {
      this.lastHoverObject = objectCell;
      this.host.emit("objectHover", {
        cellId: objectCell,
        ...(objectCell === null || pick?.object == null
          ? {}
          : { gfxId: pick.object.gfxId }),
        button: 0,
        shift: ptr?.shift ?? false,
        ctrl: ptr?.ctrl ?? false,
        screen: { x: ptr?.x ?? 0, y: ptr?.y ?? 0 },
        world: pick?.world ?? { x: 0, y: 0 },
      });
    }
    if (cellId === this.lastHoverCell) return;
    this.lastHoverCell = cellId;
    this.host.emit("cellHover", {
      cellId,
      button: 0,
      shift: ptr?.shift ?? false,
      ctrl: ptr?.ctrl ?? false,
      screen: { x: ptr?.x ?? 0, y: ptr?.y ?? 0 },
      world: pick?.world ?? { x: 0, y: 0 },
    });
  }

  /** Escena nueva: se olvida la celda anterior sin emitir y se mira de nuevo. */
  sceneChanged(): void {
    this.lastHoverCell = null;
    this.lastHoverActor = null;
    this.lastHoverObject = null;
    this.refreshHover();
  }

  // ---- Sprint 55 (T2): dedos ----

  private touchDown(p: PointerSample): void {
    const id = p.pointerId ?? 0;
    this.touches.set(id, { x: p.x, y: p.y });
    if (this.touches.size >= 2) {
      // Segundo dedo: se acabó el toque; empieza (o sigue) el gesto de cámara.
      this.endTouchPress();
      this.touchLocked = true;
      this.pinch = this.measurePinch();
      return;
    }
    if (this.touchLocked) return;
    const start = this.host.pick(p.x, p.y);
    const press: TouchPress = {
      id,
      startX: p.x,
      startY: p.y,
      shift: p.shift,
      ctrl: p.ctrl,
      time: p.time,
      moved: false,
      fired: false,
      timer: null,
      from: { cellId: start.cellId, actorId: start.actorId ?? null },
    };
    press.timer = setTimeout(() => this.longPress(press), LONG_PRESS_MS);
    this.touchPress = press;
    this.emitHold("start", p.x, p.y);
  }

  private touchMove(p: PointerSample): void {
    const id = p.pointerId ?? 0;
    if (!this.touches.has(id)) return;
    this.touches.set(id, { x: p.x, y: p.y });
    if (this.pinch !== null) {
      const next = this.measurePinch();
      if (next === null) return;
      const camera = this.host.camera;
      const pinch = this.pinch;
      camera.panBy(next.cx - pinch.cx, next.cy - pinch.cy);
      if (pinch.dist0 > 0 && next.dist0 > 0) {
        camera.zoomAt(
          next.cx,
          next.cy,
          pinch.zoom0 * (next.dist0 / pinch.dist0),
        );
      }
      pinch.cx = next.cx;
      pinch.cy = next.cy;
      this.host.cameraChanged();
      return;
    }
    const press = this.touchPress;
    if (press === null || press.id !== id || press.moved) return;
    if (Math.hypot(p.x - press.startX, p.y - press.startY) > TOUCH_SLOP_PX) {
      press.moved = true;
      if (!press.fired) {
        this.clearTimer(press);
        this.emitHold("end", press.startX, press.startY);
      }
    }
  }

  private touchUp(p: PointerSample): void {
    const id = p.pointerId ?? 0;
    this.touches.delete(id);
    if (this.touchLocked) {
      this.pinch = this.touches.size >= 2 ? this.measurePinch() : null;
      if (this.touches.size === 0) this.touchLocked = false;
      return;
    }
    const press = this.touchPress;
    if (press === null || press.id !== id) return;
    const sample: PointerSample = {
      ...p,
      shift: press.shift,
      ctrl: press.ctrl,
    };
    if (press.fired) {
      this.endTouchPress();
      return;
    }
    const moved =
      press.moved ||
      Math.hypot(p.x - press.startX, p.y - press.startY) > TOUCH_SLOP_PX;
    this.endTouchPress();
    if (!moved) {
      this.click(
        { ...sample, x: press.startX, y: press.startY, button: 0 },
        true,
      );
    } else if (press.from !== null) {
      this.drop(sample, press.from, true);
    }
  }

  /** Plazo cumplido sin moverse: hover en el punto pulsado y clic derecho. */
  private longPress(press: TouchPress): void {
    if (this.touchPress !== press || press.moved) return;
    press.timer = null;
    press.fired = true;
    this.emitHold("fire", press.startX, press.startY);
    this.touchHover = true;
    this.pointer = {
      x: press.startX,
      y: press.startY,
      shift: press.shift,
      ctrl: press.ctrl,
    };
    this.refreshHover();
    this.click(
      {
        x: press.startX,
        y: press.startY,
        button: 2,
        shift: press.shift,
        ctrl: press.ctrl,
        time: press.time + LONG_PRESS_MS,
      },
      true,
    );
  }

  /** Quita el toque en curso (con su temporizador, su aro y el hover sujeto). */
  private endTouchPress(): void {
    const press = this.touchPress;
    if (press === null) return;
    this.touchPress = null;
    this.clearTimer(press);
    if (!press.moved || press.fired)
      this.emitHold("end", press.startX, press.startY);
    if (this.touchHover) {
      this.touchHover = false;
      this.pointer = null;
      this.refreshHover();
    }
  }

  private clearTimer(press: TouchPress): void {
    if (press.timer !== null) clearTimeout(press.timer);
    press.timer = null;
  }

  private measurePinch(): Pinch | null {
    const [a, b] = [...this.touches.values()];
    if (a === undefined || b === undefined) return null;
    return {
      cx: (a.x + b.x) / 2,
      cy: (a.y + b.y) / 2,
      dist0: Math.hypot(a.x - b.x, a.y - b.y),
      zoom0: this.host.camera.zoom,
    };
  }

  private emitHold(hold: "start" | "fire" | "end", x: number, y: number): void {
    this.host.emit("touchHold", {
      cellId: null,
      button: 0,
      shift: false,
      ctrl: false,
      screen: { x, y },
      world: { x: 0, y: 0 },
      touch: true,
      hold,
    });
  }

  /** Sprint 18: arrastre con el izquierdo soltado en otra celda. */
  private drop(
    p: PointerSample,
    from: { cellId: number | null; actorId: number | null },
    touch = false,
  ): void {
    const pick = this.host.pick(p.x, p.y);
    if (pick.cellId === null || pick.cellId === from.cellId) return;
    const actorId = pick.actorId ?? null;
    this.host.emit("dragDrop", {
      cellId: pick.cellId,
      ...(actorId === null ? {} : { actorId }),
      button: 0,
      shift: p.shift,
      ctrl: p.ctrl,
      screen: { x: p.x, y: p.y },
      world: pick.world,
      ...(touch ? { touch: true as const } : {}),
      from: {
        cellId: from.cellId,
        ...(from.actorId === null ? {} : { actorId: from.actorId }),
      },
    });
  }

  private click(p: PointerSample, touch = false): void {
    const pick = this.host.pick(p.x, p.y);
    const button = p.button as 0 | 2;
    const base = {
      button,
      shift: p.shift,
      ctrl: p.ctrl,
      screen: { x: p.x, y: p.y },
      world: pick.world,
      ...(touch ? { touch: true as const } : {}),
    };
    const actorId = pick.actorId ?? null;
    const edge = pick.edge ?? null;
    if (edge !== null) {
      // Sprint 29 (T8): la barra o su sol se comen el clic (sin `cellClick`).
      this.host.emit("edgeClick", { ...base, cellId: pick.cellId, dir: edge });
    } else if (actorId !== null) {
      this.host.emit("actorClick", { ...base, cellId: pick.cellId, actorId });
    } else if (pick.object !== null) {
      this.host.emit("objectClick", {
        ...base,
        cellId: pick.object.cellId,
        gfxId: pick.object.gfxId,
      });
    } else if (pick.cellId !== null || touch) {
      // Sprint 55 (T3): un toque fuera del mapa también llega (`cellId: null`), porque cancela
      // la vista previa del combate; el clic del ratón fuera del mapa sigue sin emitir nada.
      this.host.emit("cellClick", { ...base, cellId: pick.cellId });
    }
  }
}

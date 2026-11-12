/**
 * Entrada de ratón y teclado del mundo (sprint 12, T6), sin DOM: `WorldView` traduce los eventos
 * del lienzo a estas llamadas. Reglas en `packages/world/README.md` §10 y §11: clic = soltar el
 * mismo botón con menos de 4 px de recorrido; `objectClick` gana a `cellClick`; el central y
 * `Espacio` + izquierdo panean; doble clic central restablece la cámara; `cellHover` solo al
 * cambiar de celda. Sprint 18: soltar el izquierdo tras arrastrar (sin paneo) emite `dragDrop`
 * si la celda de destino es otra (colocación, `docs/fight-ui.md` §2).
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

  constructor(host: InputHost) {
    this.host = host;
  }

  pointerDown(p: PointerSample): void {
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

  /** El puntero sale del lienzo (sin captura): hover a `null`. */
  pointerLeave(): void {
    this.pointer = null;
    if (this.press === null) this.refreshHover();
  }

  /** Arrastre cancelado (pérdida de captura, ventana sin foco). */
  cancel(): void {
    this.press = null;
    this.space = false;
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

  /** Sprint 18: arrastre con el izquierdo soltado en otra celda. */
  private drop(
    p: PointerSample,
    from: { cellId: number | null; actorId: number | null },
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
      from: {
        cellId: from.cellId,
        ...(from.actorId === null ? {} : { actorId: from.actorId }),
      },
    });
  }

  private click(p: PointerSample): void {
    const pick = this.host.pick(p.x, p.y);
    const button = p.button as 0 | 2;
    const base = {
      button,
      shift: p.shift,
      ctrl: p.ctrl,
      screen: { x: p.x, y: p.y },
      world: pick.world,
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
    } else if (pick.cellId !== null) {
      this.host.emit("cellClick", { ...base, cellId: pick.cellId });
    }
  }
}

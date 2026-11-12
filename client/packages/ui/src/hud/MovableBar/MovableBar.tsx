import { type PointerEvent, type ReactElement, useRef, useState } from "react";

import { t } from "../../i18n";
import { QuickBar, type QuickBarProps } from "../QuickBar";
import styles from "./MovableBar.module.css";

/** Esquina superior izquierda en píxeles del contenedor y orientación. */
export interface MovableBarPlace {
  x: number;
  y: number;
  vertical: boolean;
}

/** Imán a los bordes (`setOptions(16, 20, ...)`, `Banner.as:2672`). */
export const MOVABLE_BAR_SNAP = 20;
/** Con 15 huecos o más va siempre en horizontal (`FORCE_HORIZONTAL_BAR_CONTAINERS_COUNT`). */
export const MOVABLE_BAR_FORCE_ROW = 15;

/**
 * Orientación y posición tras soltar en `(x, y)` (`autoDetectBarOrientation` y `snapBar`,
 * `MovableContainerBar.as:213-283`): el borde más cercano a menos de 20 px manda; arriba o abajo,
 * en fila; a izquierda o derecha, en columna. La barra no sale del contenedor.
 */
export function placeBar(
  x: number,
  y: number,
  size: { w: number; h: number },
  bounds: { w: number; h: number },
  current: boolean,
  slots: number,
): MovableBarPlace {
  const edges: Array<[number, boolean]> = [
    [y, false],
    [bounds.h - (y + size.h), false],
    [x, true],
    [bounds.w - (x + size.w), true],
  ];
  let vertical = current;
  let best = MOVABLE_BAR_SNAP;
  for (const [d, v] of edges) {
    if (d < best) {
      best = d;
      vertical = v;
    }
  }
  if (slots >= MOVABLE_BAR_FORCE_ROW) vertical = false;
  const w = vertical === current ? size.w : size.h;
  const h = vertical === current ? size.h : size.w;
  let nx = Math.min(Math.max(0, x), Math.max(0, bounds.w - w));
  let ny = Math.min(Math.max(0, y), Math.max(0, bounds.h - h));
  if (ny < MOVABLE_BAR_SNAP) ny = 0;
  if (bounds.h - (ny + h) < MOVABLE_BAR_SNAP) ny = Math.max(0, bounds.h - h);
  if (nx < MOVABLE_BAR_SNAP) nx = 0;
  if (bounds.w - (nx + w) < MOVABLE_BAR_SNAP) nx = Math.max(0, bounds.w - w);
  return { x: nx, y: ny, vertical };
}

export interface MovableBarProps {
  /** Lo mismo que la barra del banner, con los huecos de `selectMovableBar`. */
  bar: Omit<QuickBarProps, "layout">;
  /**
   * Posición guardada; `null` = pegada a la izquierda bajo la columna de avisos del HUD flotante
   * (retrato hasta el 140 y avisos desde el 150). El Flash la centra en vertical (`Banner.as:2671`),
   * pero aquí taparía el chat flotante (decisión del sprint 51; sprint 54: de 80 a 320 para no tapar
   * el retrato).
   */
  place: MovableBarPlace | null;
  onPlace: (place: MovableBarPlace) => void;
  /** Doble clic en un asa: plegar a 0 huecos o volver al tamaño de Opciones (`Banner.as:3263-3268`). */
  onToggleCollapsed: () => void;
}

/**
 * Barra móvil de accesos rápidos (sprint 51, H31; `MovableContainerBar` del Flash): los huecos 15
 * y siguientes de la pestaña de la barra del banner, entre dos asas para arrastrarla.
 */
export function MovableBar({
  bar,
  place,
  onPlace,
  onToggleCollapsed,
}: MovableBarProps): ReactElement {
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const [live, setLive] = useState<MovableBarPlace | null>(null);
  const shown = live ?? place;

  const measure = (): {
    size: { w: number; h: number };
    bounds: { w: number; h: number };
  } | null => {
    const el = root.current;
    const parent = el?.offsetParent as HTMLElement | null | undefined;
    if (el == null || parent == null) return null;
    return {
      size: { w: el.offsetWidth, h: el.offsetHeight },
      bounds: { w: parent.clientWidth, h: parent.clientHeight },
    };
  };

  const onDown = (e: PointerEvent<HTMLButtonElement>): void => {
    const el = root.current;
    if (el === null || e.button !== 0) return;
    drag.current = {
      dx: e.clientX - el.offsetLeft,
      dy: e.clientY - el.offsetTop,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const next = (e: PointerEvent): MovableBarPlace | null => {
    const d = drag.current;
    const m = measure();
    if (d === null || m === null) return null;
    return placeBar(
      e.clientX - d.dx,
      e.clientY - d.dy,
      m.size,
      m.bounds,
      shown?.vertical ?? false,
      bar.slots.length,
    );
  };
  const onMove = (e: PointerEvent<HTMLButtonElement>): void => {
    const p = next(e);
    if (p !== null) setLive(p);
  };
  const onUp = (e: PointerEvent<HTMLButtonElement>): void => {
    const p = next(e);
    drag.current = null;
    setLive(null);
    if (p !== null) onPlace(p);
  };

  const vertical = shown?.vertical ?? false;
  const handle = (part: "start" | "end"): ReactElement => (
    <button
      type="button"
      className={styles.handle}
      data-part={part}
      aria-label={t("hud.movableBar.handle")}
      title={t("hud.movableBar.handle")}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={() => {
        drag.current = null;
        setLive(null);
      }}
      onDoubleClick={onToggleCollapsed}
    />
  );
  return (
    <div
      ref={root}
      className={styles.root}
      data-vertical={vertical}
      data-hud="movable-bar"
      style={
        shown === null
          ? { left: 0, top: "calc(320 * var(--u))" }
          : { left: shown.x, top: shown.y }
      }
    >
      {handle("start")}
      {bar.slots.length > 0 && (
        <QuickBar {...bar} layout={vertical ? "column" : "row"} />
      )}
      {handle("end")}
    </div>
  );
}

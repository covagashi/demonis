/**
 * Pulsación larga en la interfaz (sprint 55, T2): lo que con el ratón sale al pasar por encima
 * (la ficha rápida del retrato, la ficha de un luchador de la línea de turnos) sale con el dedo al
 * mantener pulsado. Mismos plazos que el mundo (`packages/world/src/input.ts`): 500 ms sin salir de
 * 10 px. Tras una pulsación larga, el clic que el navegador manda al soltar no cuenta. Solo Pointer
 * Events, que valen igual en Chromium, Firefox y Safari. Con el ratón no hace nada.
 */

import {
  type MouseEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from "react";

/** Plazo de la pulsación larga (ms). */
export const LONG_PRESS_MS = 500;
/** Recorrido máximo del dedo (px CSS) para que siga contando como pulsación. */
export const TOUCH_SLOP_PX = 10;

/**
 * `pointerType` de un dedo o un lápiz. Vacío o ausente (los eventos sintéticos de las pruebas,
 * algún navegador antiguo) cuenta como ratón, que es lo que había hasta ahora.
 */
export function isTouchPointer(type: string | undefined | null): boolean {
  return type === "touch" || type === "pen";
}

export interface LongPressHandlers {
  onPointerDown(e: PointerEvent): void;
  onPointerMove(e: PointerEvent): void;
  onPointerUp(e: PointerEvent): void;
  onPointerCancel(e: PointerEvent): void;
  onClickCapture(e: MouseEvent): void;
  onContextMenu(e: MouseEvent): void;
}

/**
 * Manejadores de la pulsación larga para un elemento. `onHold(true)` al cumplirse el plazo y
 * `onHold(false)` al soltar o cancelar después.
 */
export function useLongPress(
  onHold: (held: boolean) => void,
): LongPressHandlers {
  const live = useRef(onHold);
  live.current = onHold;
  const press = useRef<{
    id: number;
    x: number;
    y: number;
    timer: ReturnType<typeof setTimeout> | null;
    fired: boolean;
  } | null>(null);
  /** Hubo pulsación larga: el próximo clic (el de soltar) se descarta. */
  const swallow = useRef(false);

  const stop = useCallback((): void => {
    const current = press.current;
    press.current = null;
    if (current === null) return;
    if (current.timer !== null) clearTimeout(current.timer);
    if (current.fired) {
      swallow.current = true;
      live.current(false);
    }
  }, []);

  useEffect(() => stop, [stop]);

  return useMemo<LongPressHandlers>(
    () => ({
      onPointerDown(e) {
        if (!isTouchPointer(e.pointerType)) return;
        stop();
        swallow.current = false;
        const next = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          timer: null as ReturnType<typeof setTimeout> | null,
          fired: false,
        };
        next.timer = setTimeout(() => {
          if (press.current !== next) return;
          next.timer = null;
          next.fired = true;
          live.current(true);
        }, LONG_PRESS_MS);
        press.current = next;
      },
      onPointerMove(e) {
        const current = press.current;
        if (current === null || current.id !== e.pointerId || current.fired) {
          return;
        }
        if (
          Math.hypot(e.clientX - current.x, e.clientY - current.y) >
          TOUCH_SLOP_PX
        ) {
          stop();
        }
      },
      onPointerUp(e) {
        if (press.current?.id === e.pointerId) stop();
      },
      onPointerCancel(e) {
        if (press.current?.id === e.pointerId) stop();
      },
      onClickCapture(e) {
        if (!swallow.current) return;
        swallow.current = false;
        e.preventDefault();
        e.stopPropagation();
      },
      onContextMenu(e) {
        // Android abre el menú del navegador con la pulsación larga.
        if (press.current !== null || swallow.current) e.preventDefault();
      },
    }),
    [stop],
  );
}

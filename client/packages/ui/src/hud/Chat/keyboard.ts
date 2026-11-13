/**
 * Teclado del sistema en móvil y tableta (sprint 55, T5). `window.visualViewport` es el área que de
 * verdad se ve: con el teclado abierto mide menos de alto (Android) o se desplaza (`offsetTop`, iOS al
 * enfocar un campo). `computeKeyboardBox` es aritmética pura; `useKeyboardBox` la conecta con los
 * eventos `resize` y `scroll` del `visualViewport`.
 */

import { useEffect, useState } from "react";

/** Lo que usamos de `VisualViewport` (px CSS). */
export interface ViewportLike {
  height: number;
  offsetTop: number;
}

/** Zona visible sobre el teclado, en px CSS desde el borde superior de la ventana. */
export interface KeyboardBox {
  top: number;
  height: number;
}

/**
 * Alto mínimo (px CSS) que debe quitar el teclado para darlo por abierto. Las barras de
 * direcciones de Safari y Chrome mueven el área visible unas decenas de píxeles; un teclado ocupa
 * más de 150 incluso en horizontal.
 */
export const KEYBOARD_MIN_INSET = 120;

/**
 * Zona que deja libre el teclado, o `null` si no hay teclado. `innerHeight` es el alto de la ventana
 * de diseño (no cambia con el teclado en iOS ni en Android con `resizes-visual`); lo que falta bajo
 * el área visible es el teclado.
 */
export function computeKeyboardBox(
  viewport: ViewportLike,
  innerHeight: number,
): KeyboardBox | null {
  const inset = innerHeight - viewport.height - viewport.offsetTop;
  if (!Number.isFinite(inset) || inset < KEYBOARD_MIN_INSET) return null;
  return {
    top: Math.max(0, viewport.offsetTop),
    height: Math.max(0, viewport.height),
  };
}

/** Margen (px CSS) entre el panel y el borde del área visible. */
export const KEYBOARD_PANEL_GAP = 4;

/**
 * Caja del panel del chat con el teclado: ocupa el área visible menos un margen, así la línea de
 * escribir (abajo del panel) queda justo encima del teclado.
 */
export function chatPanelBox(box: KeyboardBox): KeyboardBox {
  return {
    top: box.top + KEYBOARD_PANEL_GAP,
    height: Math.max(0, box.height - 2 * KEYBOARD_PANEL_GAP),
  };
}

/**
 * Caja libre sobre el teclado mientras esté abierto (`enabled`), o `null`. Se vuelve a calcular en
 * cada `resize` y `scroll` del `visualViewport`, y al girar la ventana.
 */
export function useKeyboardBox(enabled: boolean): KeyboardBox | null {
  const [box, setBox] = useState<KeyboardBox | null>(null);
  useEffect(() => {
    const vv = typeof window === "undefined" ? null : window.visualViewport;
    if (!enabled || vv === null || vv === undefined) {
      setBox(null);
      return;
    }
    const update = (): void => {
      const next = computeKeyboardBox(vv, window.innerHeight);
      setBox((prev) =>
        prev?.top === next?.top && prev?.height === next?.height ? prev : next,
      );
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [enabled]);
  return box;
}

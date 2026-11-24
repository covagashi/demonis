/**
 * Teclas de atajo en las esquinas del HUD (sprint 63, T4). El Flash no las enseña siempre: salen en
 * el aviso del botón al pasar el ratón y, además, mientras se mantiene la tecla de ayuda (`Alt`), o
 * siempre con el ajuste `display.keyLabels`. Nunca en táctil (no hay teclado).
 *
 * `Alt` sola no es ningún atajo: el registro no admite un modificador suelto (`eventToBinding`
 * devuelve `null`), así que mantenerla no dispara nada; `Alt+H` y los `Alt+N` de Héroes siguen igual.
 */

import { useSyncExternalStore } from "react";

import { isTouchDevice, useDeviceMode } from "../device";
import { useSetting } from "../settings/useSettings";

/** Tecla que se mantiene para ver las teclas de atajo (`KeyboardEvent.key`). */
export const KEY_HINT_KEY = "Alt";

let held = false;
const listeners = new Set<() => void>();
let detach: (() => void) | undefined;

function set(next: boolean): void {
  if (held === next) return;
  held = next;
  for (const l of [...listeners]) l();
}

function attach(): () => void {
  const onDown = (event: KeyboardEvent): void => {
    if (event.key === KEY_HINT_KEY) {
      set(true);
    } else if (!event.altKey) {
      // Se soltó fuera de la ventana (Alt+Tab): la siguiente tecla sin Alt lo corrige.
      set(false);
    }
  };
  const onUp = (event: KeyboardEvent): void => {
    if (event.key !== KEY_HINT_KEY) return;
    set(false);
    // Sin esto, soltar Alt sola abre el menú del navegador en Firefox y en Windows.
    event.preventDefault();
  };
  const onBlur = (): void => set(false);
  window.addEventListener("keydown", onDown, true);
  window.addEventListener("keyup", onUp, true);
  window.addEventListener("blur", onBlur);
  return () => {
    window.removeEventListener("keydown", onDown, true);
    window.removeEventListener("keyup", onUp, true);
    window.removeEventListener("blur", onBlur);
  };
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0 && typeof window !== "undefined") {
    detach = attach();
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      detach?.();
      detach = undefined;
      held = false;
    }
  };
}

const snapshot = (): boolean => held;
const serverSnapshot = (): boolean => false;

/** `Alt` mantenida ahora mismo (para pruebas y para el catálogo). */
export function useKeyHintHeld(): boolean {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}

/** Se pintan las teclas de atajo: ajuste fijo o `Alt` mantenida, y nunca en táctil. */
export function useKeyHints(): boolean {
  const touch = isTouchDevice(useDeviceMode());
  const always = useSetting("display.keyLabels");
  const holding = useKeyHintHeld();
  return !touch && (always || holding);
}

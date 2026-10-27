import { useSyncExternalStore } from "react";

import { getSettings, subscribeSettings } from "./settings/useSettings";

/** Lienzo lógico de la interfaz (C8). */
export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 800;
export const MIN_UI_SCALE = 0.75;
export const MAX_UI_SCALE = 2;

/** `clamp(0.75, min(w / 1280, h / 800), 2)`. */
export function computeUiScale(width: number, height: number): number {
  const fit = Math.min(width / CANVAS_WIDTH, height / CANVAS_HEIGHT);
  if (!Number.isFinite(fit)) return 1;
  return Math.min(MAX_UI_SCALE, Math.max(MIN_UI_SCALE, fit));
}

/** `display.uiScale` (sprint 30, T6a): `"auto"` calcula con la ventana; un número la fija. */
export function resolveUiScale(
  width: number,
  height: number,
  setting: "auto" | number,
): number {
  if (typeof setting === "number" && Number.isFinite(setting)) {
    return Math.min(MAX_UI_SCALE, Math.max(MIN_UI_SCALE, setting));
  }
  return computeUiScale(width, height);
}

let current = 1;
const listeners = new Set<() => void>();

function publish(scale: number, root: HTMLElement): void {
  // CSSOM: compatible con la CSP de apps/desktop (no inyecta <style>).
  root.style.setProperty("--ui-scale", String(scale));
  if (scale === current) return;
  current = scale;
  for (const listener of listeners) listener();
}

/**
 * Calcula `--ui-scale` ahora y en cada `resize` (agrupado con requestAnimationFrame) y lo
 * escribe en `documentElement`. Respeta `display.uiScale` y lo aplica en caliente al cambiarlo.
 * Devuelve la función que deja de escuchar.
 */
export function startUiScale(win: Window = window): () => void {
  const root = win.document.documentElement;
  let frame = 0;
  const update = (): void => {
    frame = 0;
    publish(
      resolveUiScale(
        win.innerWidth,
        win.innerHeight,
        getSettings().display.uiScale,
      ),
      root,
    );
  };
  const onResize = (): void => {
    if (frame === 0) frame = win.requestAnimationFrame(update);
  };
  update();
  win.addEventListener("resize", onResize);
  const offSettings = subscribeSettings(update);
  return () => {
    offSettings();
    win.removeEventListener("resize", onResize);
    if (frame !== 0) win.cancelAnimationFrame(frame);
  };
}

/** Fija la escala (catálogo, tests y capturas, que trabajan a 1). */
export function setUiScale(scale: number, root?: HTMLElement): void {
  publish(scale, root ?? document.documentElement);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot(): number {
  return current;
}

/** Escala actual; el componente se vuelve a pintar cuando cambia. */
export function useUiScale(): number {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

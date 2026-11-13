import { useSyncExternalStore } from "react";

import {
  type DeviceMode,
  detectDevice,
  needsRotation,
  parseDeviceSetting,
  publishDevice,
  resolveDevice,
} from "./device";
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

/** Alto lógico del lienzo del móvil (maqueta v17: 844×390 CSS a escala 1). */
export const PHONE_CANVAS_HEIGHT = 390;

/** Lienzo lógico y escala de un modo de dispositivo en una ventana de `width` x `height` px CSS. */
export interface StageLayout {
  mode: DeviceMode;
  /** `--ui-scale`: px CSS por unidad lógica. */
  scale: number;
  /** Lienzo lógico (`--stage-w` x `--stage-h`). */
  width: number;
  height: number;
}

/** Recorta a centésimas por abajo: el lienzo nunca mide más que la ventana. */
function floor2(v: number): number {
  return Math.floor(v * 100 + 1e-6) / 100;
}

function clampScale(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 1;
  return Math.min(MAX_UI_SCALE, v);
}

/**
 * Lienzo de cada modo (sprint 55, T1):
 *
 * - `desktop`: 1280×800 con `resolveUiScale`, como hasta ahora.
 * - `tablet`: el HUD del PC; la escala ajusta 1280×800 dentro de la ventana y el lienzo crece por el
 *   lado que sobra (1180×820 da 1280×890), así el mapa se queda igual y las franjas se alargan.
 * - `phone`: 390 de alto lógico a escala 1 (844×390 da 844×390); la escala es el lado corto entre
 *   390, sin bajar de 1 para que una casilla de 44 mida al menos 44 px CSS (780×360 da 780×360 a
 *   escala 1; 932×430, 845×390 a 1,1). El ancho es el que deje la ventana.
 *
 * En los modos táctiles `display.uiScale` no cuenta (es un ajuste del PC).
 */
export function computeStageLayout(
  mode: DeviceMode,
  width: number,
  height: number,
  setting: "auto" | number = "auto",
): StageLayout {
  if (mode === "desktop") {
    return {
      mode,
      scale: resolveUiScale(width, height, setting),
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
    };
  }
  const scale =
    mode === "tablet"
      ? clampScale(Math.min(width / CANVAS_WIDTH, height / CANVAS_HEIGHT))
      : clampScale(Math.max(1, Math.min(width, height) / PHONE_CANVAS_HEIGHT));
  return {
    mode,
    scale,
    width: floor2(Math.max(1, width) / scale),
    height: floor2(Math.max(1, height) / scale),
  };
}

let current = 1;
let stage = { width: CANVAS_WIDTH, height: CANVAS_HEIGHT };
const listeners = new Set<() => void>();

function publish(scale: number, root: HTMLElement): void {
  // CSSOM: compatible con la CSP de apps/web (no inyecta <style>).
  root.style.setProperty("--ui-scale", String(scale));
  if (scale === current) return;
  current = scale;
  for (const listener of listeners) listener();
}

function publishLayout(
  layout: StageLayout,
  portrait: boolean,
  root: HTMLElement,
): void {
  root.style.setProperty("--stage-w", String(layout.width));
  root.style.setProperty("--stage-h", String(layout.height));
  root.dataset.device = layout.mode;
  root.dataset.orientation = portrait ? "portrait" : "landscape";
  stage = { width: layout.width, height: layout.height };
  publishDevice({ mode: layout.mode, portrait });
  publish(layout.scale, root);
}

/** Lienzo lógico vigente (1280×800 en el PC, y sin `startUiScale`). */
export function getStageSize(): { width: number; height: number } {
  return stage;
}

/** `?device=` de la URL (pruebas a mano en un dispositivo real); `null` si no viene o no vale. */
function urlDevice(win: Window): DeviceMode | null {
  try {
    const value = parseDeviceSetting(
      new URLSearchParams(win.location?.search ?? "").get("device"),
    );
    return value === "auto" ? null : value;
  } catch {
    return null;
  }
}

/**
 * Calcula el modo de dispositivo, `--ui-scale` y el lienzo lógico (`--stage-w`, `--stage-h`) ahora
 * y en cada `resize` (agrupado con requestAnimationFrame), al cambiar el puntero (conectar un ratón
 * a una tableta) y al cambiar los ajustes, y los escribe en `documentElement` junto con
 * `data-device` y `data-orientation`. Respeta `display.uiScale` en el PC y `display.device` (o
 * `?device=`) para forzar el modo. Devuelve la función que deja de escuchar.
 */
export function startUiScale(win: Window = window): () => void {
  const root = win.document.documentElement;
  const coarse =
    typeof win.matchMedia === "function"
      ? win.matchMedia("(pointer: coarse)")
      : null;
  const forced = urlDevice(win);
  let frame = 0;
  const update = (): void => {
    frame = 0;
    const display = getSettings().display;
    const width = win.innerWidth;
    const height = win.innerHeight;
    const mode =
      forced ??
      resolveDevice(
        parseDeviceSetting(display.device),
        detectDevice({ coarse: coarse?.matches ?? false, width, height }),
      );
    publishLayout(
      computeStageLayout(mode, width, height, display.uiScale),
      needsRotation(mode, width, height),
      root,
    );
  };
  const onResize = (): void => {
    if (frame === 0) frame = win.requestAnimationFrame(update);
  };
  update();
  win.addEventListener("resize", onResize);
  coarse?.addEventListener?.("change", onResize);
  const offSettings = subscribeSettings(update);
  return () => {
    offSettings();
    win.removeEventListener("resize", onResize);
    coarse?.removeEventListener?.("change", onResize);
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

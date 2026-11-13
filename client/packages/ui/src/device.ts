/**
 * Modo de dispositivo (sprint 55, T1): `desktop`, `tablet` o `phone`, según el puntero y el tamaño
 * de la pantalla, nunca según el navegador. Aritmética pura; `startUiScale` (`scale.ts`) la lee de
 * `matchMedia("(pointer: coarse)")` y de la ventana, y la publica en `data-device` de la raíz.
 */

import { useSyncExternalStore } from "react";

export type DeviceMode = "desktop" | "tablet" | "phone";
/** `display.device`: `"auto"` detecta; el resto lo fuerza (pruebas, o un ratón en una tableta). */
export type DeviceSetting = "auto" | DeviceMode;

/** Lado corto (px CSS) a partir del cual una pantalla táctil es una tableta y no un móvil. */
export const TABLET_MIN_SHORT_SIDE = 600;

export interface DeviceInput {
  /** `matchMedia("(pointer: coarse)").matches`: el puntero principal es un dedo. */
  coarse: boolean;
  /** Ventana en px CSS (`innerWidth`, `innerHeight`). */
  width: number;
  height: number;
}

/**
 * `desktop` con puntero fino (ratón, aunque la pantalla sea táctil); con puntero grueso, `tablet` si
 * el lado corto mide 600 o más y `phone` si no. El lado corto no cambia al girar el dispositivo.
 */
export function detectDevice({
  coarse,
  width,
  height,
}: DeviceInput): DeviceMode {
  if (!coarse) return "desktop";
  return Math.min(width, height) >= TABLET_MIN_SHORT_SIDE ? "tablet" : "phone";
}

/** Lo forzado por el ajuste (o por `?device=`) gana a lo detectado. */
export function resolveDevice(
  setting: DeviceSetting | null | undefined,
  detected: DeviceMode,
): DeviceMode {
  return setting === "desktop" || setting === "tablet" || setting === "phone"
    ? setting
    : detected;
}

/** Valor de `?device=` o del ajuste, si es uno de los modos; `null` si no. */
export function parseDeviceSetting(value: unknown): DeviceSetting | null {
  return value === "auto" ||
    value === "desktop" ||
    value === "tablet" ||
    value === "phone"
    ? value
    : null;
}

/** Entrada táctil: sin ratón por encima, sin teclas en las esquinas, «Toca» en lugar de «Clic». */
export function isTouchDevice(mode: DeviceMode): boolean {
  return mode !== "desktop";
}

/** En vertical (más alto que ancho) un dispositivo táctil enseña el aviso de girarlo. */
export function needsRotation(
  mode: DeviceMode,
  width: number,
  height: number,
): boolean {
  return isTouchDevice(mode) && height > width;
}

export interface DeviceState {
  mode: DeviceMode;
  /** Más alto que ancho. */
  portrait: boolean;
}

const DESKTOP: DeviceState = Object.freeze({
  mode: "desktop",
  portrait: false,
});
let current: DeviceState = DESKTOP;
const listeners = new Set<() => void>();

/** Publica el modo (lo llama `startUiScale`); avisa solo si cambia. */
export function publishDevice(next: DeviceState): void {
  if (next.mode === current.mode && next.portrait === current.portrait) return;
  current = Object.freeze({ ...next });
  for (const listener of [...listeners]) listener();
}

/** Modo actual (sin `startUiScale`, como en el catálogo y los tests, `desktop`). */
export function getDevice(): DeviceState {
  return current;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot(): DeviceState {
  return current;
}

/** Modo y orientación; el componente se vuelve a pintar al girar o al conectar un ratón. */
export function useDevice(): DeviceState {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Atajo: solo el modo. */
export function useDeviceMode(): DeviceMode {
  return useDevice().mode;
}

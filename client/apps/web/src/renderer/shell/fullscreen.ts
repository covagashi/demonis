/**
 * Pantalla completa (atajo `fullscreen`, sprint 30 T6b; fila de «Opciones», sprint 39 T3). Usa la
 * API HTML, que el navegador aplica a la pestaña. Safari anterior a la 16.4 solo tiene la versión con prefijo `webkit`.
 */

import { useEffect, useSyncExternalStore } from "react";

interface PrefixedDocument {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => void;
}

interface PrefixedElement {
  webkitRequestFullscreen?: () => void;
}

function fullscreenElement(doc: Document): Element | null {
  return (
    doc.fullscreenElement ??
    (doc as Document & PrefixedDocument).webkitFullscreenElement ??
    null
  );
}

/** La página puede pedir la pantalla completa (no en un `iframe` sin permiso ni en iPhone). */
export function fullscreenAvailable(doc: Document = document): boolean {
  return (
    doc.fullscreenEnabled === true ||
    (doc as Document & PrefixedDocument).webkitFullscreenEnabled === true
  );
}

export function isFullscreen(doc: Document = document): boolean {
  return fullscreenElement(doc) !== null;
}

export function toggleFullscreen(doc: Document = document): void {
  if (isFullscreen(doc)) {
    if (typeof doc.exitFullscreen === "function") {
      void doc.exitFullscreen().catch(() => {});
    } else {
      (doc as Document & PrefixedDocument).webkitExitFullscreen?.();
    }
    return;
  }
  const root = doc.documentElement;
  if (typeof root.requestFullscreen === "function") {
    void root.requestFullscreen().catch(() => {});
  } else {
    (root as HTMLElement & PrefixedElement).webkitRequestFullscreen?.();
  }
}

function subscribe(cb: () => void): () => void {
  document.addEventListener("fullscreenchange", cb);
  document.addEventListener("webkitfullscreenchange", cb);
  return () => {
    document.removeEventListener("fullscreenchange", cb);
    document.removeEventListener("webkitfullscreenchange", cb);
  };
}

/** `true` mientras la página está en pantalla completa (la quite el atajo, la fila o `Esc`). */
export function useFullscreen(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => isFullscreen(),
    () => false,
  );
}

// ---- Pantalla completa al entrar al mundo en pantallas táctiles (sprint 55, T7) ----

/** Lo que decide si hay que pedir la pantalla completa; separado del DOM para probarlo. */
export interface AutoFullscreenEnv {
  /** `matchMedia("(pointer: coarse)")`: el puntero principal es un dedo. */
  coarse: boolean;
  /** App instalada (`display-mode: standalone` o `fullscreen`, o `navigator.standalone` en iOS). */
  installed: boolean;
  /** Ya está en pantalla completa. */
  fullscreen: boolean;
  /** El navegador ofrece la API (no en iPhone). */
  available: boolean;
}

/**
 * Pedir la pantalla completa al primer toque tras entrar al mundo: solo en táctiles, si no se está
 * ya en la app instalada ni en pantalla completa, y solo donde el navegador tiene la API. En el
 * iPhone `available` es falso: ahí solo vale la app instalada, que ya va a pantalla completa.
 */
export function shouldRequestFullscreen(env: AutoFullscreenEnv): boolean {
  return env.coarse && !env.installed && !env.fullscreen && env.available;
}

export function readAutoFullscreenEnv(
  win: Window = window,
  doc: Document = document,
): AutoFullscreenEnv {
  const matches = (q: string): boolean => win.matchMedia?.(q).matches === true;
  return {
    coarse: matches("(pointer: coarse)"),
    installed:
      matches("(display-mode: standalone)") ||
      matches("(display-mode: fullscreen)") ||
      (win.navigator as Navigator & { standalone?: boolean }).standalone ===
        true,
    fullscreen: isFullscreen(doc),
    available: fullscreenAvailable(doc),
  };
}

/** Pide la pantalla completa (necesita un gesto del usuario) y resuelve `true` si la concede. */
export async function requestFullscreen(
  doc: Document = document,
): Promise<boolean> {
  const root = doc.documentElement;
  try {
    if (typeof root.requestFullscreen === "function") {
      await root.requestFullscreen();
      return true;
    }
    const prefixed = (root as HTMLElement & PrefixedElement)
      .webkitRequestFullscreen;
    if (prefixed === undefined) return false;
    prefixed.call(root);
    return true;
  } catch {
    return false;
  }
}

/** Bloquea la orientación en horizontal; sin la API (Safari) o si falla, no hace nada. */
export async function lockLandscape(win: Window = window): Promise<void> {
  const orientation = win.screen?.orientation as
    | (ScreenOrientation & { lock?: (o: string) => Promise<void> })
    | undefined;
  if (typeof orientation?.lock !== "function") return;
  try {
    await orientation.lock("landscape");
  } catch {
    // Sin permiso o no soportado: el aviso de girar del sprint cubre ese caso.
  }
}

/**
 * Arma el primer toque (`pointerdown` o `touchend`, el que llegue antes) para pasar a pantalla
 * completa y bloquear la orientación. Devuelve la función que lo desarma.
 */
export function armFullscreenOnTouch(
  win: Window = window,
  doc: Document = document,
): () => void {
  const events = ["pointerdown", "touchend"] as const;
  const disarm = (): void => {
    for (const type of events) win.removeEventListener(type, onTouch, true);
  };
  function onTouch(): void {
    disarm();
    if (!shouldRequestFullscreen(readAutoFullscreenEnv(win, doc))) return;
    void requestFullscreen(doc).then((ok) =>
      ok ? lockLandscape(win) : undefined,
    );
  }
  for (const type of events) win.addEventListener(type, onTouch, true);
  return disarm;
}

/** Con `active` (el jugador está en el mundo), arma la pantalla completa en el primer toque. */
export function useFullscreenOnEnter(active: boolean): void {
  useEffect(() => (active ? armFullscreenOnTouch() : undefined), [active]);
}

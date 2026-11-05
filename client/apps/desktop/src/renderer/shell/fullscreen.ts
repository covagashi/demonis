/**
 * Pantalla completa (atajo `fullscreen`, sprint 30 T6b; fila de «Opciones», sprint 39 T3). Usa la
 * API HTML, que Electron aplica a la ventana y el navegador a la pestaña; no hace falta IPC con el
 * `BrowserWindow`. Safari anterior a la 16.4 solo tiene la versión con prefijo `webkit`.
 */

import { useSyncExternalStore } from "react";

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

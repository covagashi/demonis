/**
 * Instancia única (sprint 31, T1): una segunda ejecución enfoca la ventana existente, porque
 * todas las sesiones viven en una sola ventana. Pura: el `main` le pasa la ventana.
 */

/** Superficie de `BrowserWindow` que usamos para enfocar. */
export interface FocusableWindow {
  isDestroyed(): boolean;
  isMinimized(): boolean;
  restore(): void;
  show(): void;
  focus(): void;
}

/** Restaura (si está minimizada), muestra y enfoca; no hace nada con una ventana destruida. */
export function focusExistingWindow(win: FocusableWindow | null): boolean {
  if (win === null || win.isDestroyed()) return false;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  return true;
}

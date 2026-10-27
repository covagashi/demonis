/**
 * Pantalla completa (atajo `fullscreen`, sprint 30 T6b). Usa la API HTML de Chromium, que Electron
 * aplica a la ventana en Windows, macOS y Linux; no hace falta IPC con el `BrowserWindow`.
 */

export function toggleFullscreen(doc: Document = document): void {
  if (doc.fullscreenElement !== null) {
    void doc.exitFullscreen().catch(() => {});
    return;
  }
  void doc.documentElement.requestFullscreen().catch(() => {});
}

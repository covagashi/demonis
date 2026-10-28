/**
 * Endurecimiento del `main` (sprint 31, revisión final). Puro: el `main` le pasa `argv`, el
 * `package.json` del paquete y el `webContents`, así se prueba sin Electron.
 *
 * - Paquete de pruebas (`isTestPackage`): además de las DevTools remotas, solo él acepta
 *   `--update-base-url`; un paquete normal usa la base de `resources/dc-release.json`.
 * - DevTools remotas (pregunta 11 del sprint): `--remote-debugging-port` o `-pipe` dan control
 *   total del renderer (y, por el puente, de los secretos descifrados). En un paquete solo se
 *   aceptan si se construyó para los e2e (`release-build.mjs --e2e`, que fija
 *   `dcE2E` en el `package.json` de `app.asar`). Sin empaquetar (desarrollo y
 *   `_electron.launch` de Playwright) siguen permitidas.
 * - Navegación: la ventana solo muestra la página propia; ni enlaces ni `window.open`.
 */

/** Interruptores de Chromium que abren las DevTools remotas. */
export const REMOTE_DEBUG_SWITCHES: readonly string[] = Object.freeze([
  "remote-debugging-port",
  "remote-debugging-pipe",
  "remote-debugging-address",
]);

/** Argumentos de `argv` que piden DevTools remotas (`--remote-debugging-*`). */
export function remoteDebugArgs(argv: readonly string[]): string[] {
  return argv.filter((arg) => /^--remote-debugging-/i.test(arg));
}

/** `true` si este proceso puede abrir DevTools remotas. */
export function isTestPackage(opts: {
  isPackaged: boolean;
  /** `package.json` de `app.getAppPath()`, ya leído; `null` si no se pudo leer. */
  appPackage: unknown;
}): boolean {
  if (!opts.isPackaged) return true;
  const pkg = opts.appPackage as { dcE2E?: unknown } | null;
  return pkg?.dcE2E === true;
}

/** Superficie de `webContents` que se endurece. */
export interface NavigableContents {
  on(
    event: "will-navigate" | "will-redirect",
    listener: (event: { preventDefault(): void; url: string }) => void,
  ): unknown;
  setWindowOpenHandler(handler: () => { action: "deny" }): void;
}

/** Bloquea cualquier navegación y ventana nueva iniciada por la página. */
export function hardenWebContents(
  contents: NavigableContents,
  log: (event: string) => void = () => undefined,
): void {
  const block = (event: { preventDefault(): void }): void => {
    event.preventDefault();
    log("navigation-blocked");
  };
  contents.on("will-navigate", block);
  contents.on("will-redirect", block);
  contents.setWindowOpenHandler(() => {
    log("window-open-blocked");
    return { action: "deny" };
  });
}

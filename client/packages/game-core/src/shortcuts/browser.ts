/**
 * Combinaciones que se queda el navegador (sprint 39, T1). Chromium y Firefox no dejan que la
 * página cancele las de pestañas y ventanas (`Ctrl+W`, `Ctrl+T`, `Ctrl+N`, `Ctrl+Tab`...); las de
 * recargar, pantalla completa del navegador, herramientas de desarrollo y salir sí llegan, pero
 * quitárselas al jugador sería peor que no tenerlas. Ningún atajo de fábrica las usa; la
 * validación las trata como reservadas para que no se puedan asignar. Sin DOM.
 */

import type { Binding } from "./registry";

export type BrowserShortcutGroup =
  | "browser.tabs"
  | "browser.reload"
  | "browser.fullscreen"
  | "browser.devtools"
  | "browser.quit";

export interface BrowserShortcut {
  readonly name: BrowserShortcutGroup;
  readonly binding: Binding;
}

/** `c` Ctrl, `s` Mayús, `a` Alt (como `bd` del registro). */
function reserve(
  name: BrowserShortcutGroup,
  key: string,
  mods = "",
): BrowserShortcut {
  return Object.freeze({
    name,
    binding: Object.freeze({
      key,
      ctrl: mods.includes("c"),
      shift: mods.includes("s"),
      alt: mods.includes("a"),
    }),
  });
}

export const BROWSER_SHORTCUTS: readonly BrowserShortcut[] = Object.freeze([
  reserve("browser.tabs", "W", "c"),
  reserve("browser.tabs", "T", "c"),
  reserve("browser.tabs", "N", "c"),
  reserve("browser.tabs", "W", "cs"),
  reserve("browser.tabs", "T", "cs"),
  reserve("browser.tabs", "N", "cs"),
  reserve("browser.tabs", "P", "cs"),
  reserve("browser.tabs", "Tab", "c"),
  reserve("browser.tabs", "Tab", "cs"),
  reserve("browser.tabs", "PageUp", "c"),
  reserve("browser.tabs", "PageDown", "c"),
  reserve("browser.reload", "F5"),
  reserve("browser.reload", "F5", "c"),
  reserve("browser.reload", "R", "c"),
  reserve("browser.reload", "R", "cs"),
  reserve("browser.fullscreen", "F11"),
  reserve("browser.devtools", "F12"),
  reserve("browser.devtools", "I", "cs"),
  reserve("browser.devtools", "J", "cs"),
  reserve("browser.quit", "Q", "c"),
  reserve("browser.quit", "Q", "cs"),
  reserve("browser.quit", "F4", "a"),
]);

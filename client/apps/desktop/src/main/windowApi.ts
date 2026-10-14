/**
 * `window` de C2 en el `main`: `setTitle` y `flashFrame`. `isFocused` se resuelve en el
 * preload (`document.hasFocus()`), sin IPC.
 */

import { MAX_TITLE_LENGTH } from "../shared/ipc";

/** Superficie de `BrowserWindow` que usamos. */
export interface WindowLike {
  setTitle(title: string): void;
  flashFrame(flash: boolean): void;
  isDestroyed(): boolean;
}

// Caracteres de control: C0, DEL y C1.
// biome-ignore lint/suspicious/noControlCharactersInRegex: se buscan justo los de control
const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f]/g;

/** Quita caracteres de control, recorta espacios y limita a `MAX_TITLE_LENGTH`. */
export function sanitizeTitle(title: string): string {
  return title
    .replace(CONTROL_RE, "")
    .trim()
    .slice(0, MAX_TITLE_LENGTH)
    .trimEnd();
}

export interface WindowApi {
  setTitle(title: unknown): void;
  flashFrame(on: unknown): void;
}

export function createWindowApi(win: WindowLike): WindowApi {
  return {
    setTitle(title) {
      if (typeof title !== "string" || win.isDestroyed()) return;
      win.setTitle(sanitizeTitle(title));
    },
    flashFrame(on) {
      if (typeof on !== "boolean" || win.isDestroyed()) return;
      win.flashFrame(on);
    },
  };
}

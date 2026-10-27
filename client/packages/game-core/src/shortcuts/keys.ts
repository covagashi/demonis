/**
 * Teclas canónicas y etiquetas (sprint 30, T4). Sin DOM: `KeyLike` es lo mínimo de un
 * `KeyboardEvent` (que encaja tal cual).
 */

import type { Binding } from "./registry";

export interface KeyLike {
  /** `KeyboardEvent.code`. */
  readonly code: string;
  /** `KeyboardEvent.key`. */
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
  readonly metaKey: boolean;
}

const MODIFIER_CODES =
  /^(?:Shift|Control|Alt|Meta|OS)(?:Left|Right)?$|^(?:CapsLock|NumLock|ScrollLock|Fn)$/;

/**
 * Tecla canónica: si `code` es `KeyA`..`KeyZ` y `key` es una sola letra latina, esa letra en
 * mayúscula (así `I` es la misma en QWERTY, AZERTY y QWERTZ); si no, `code` tal cual (los
 * dígitos van por posición física). `null` para una tecla solo modificadora o sin código.
 */
export function canonicalKey(e: KeyLike): string | null {
  if (e.code === "" || MODIFIER_CODES.test(e.code)) return null;
  if (/^Key[A-Z]$/.test(e.code) && /^[A-Za-z]$/.test(e.key)) {
    return e.key.toUpperCase();
  }
  return e.code;
}

const NAMES: Readonly<Record<string, string>> = Object.freeze({
  Escape: "Esc",
  Enter: "Intro",
  NumpadEnter: "Intro numérico",
  Space: "Espacio",
  Backspace: "Retroceso",
  Delete: "Supr",
  Insert: "Ins",
  Tab: "Tab",
  Home: "Inicio",
  End: "Fin",
  PageUp: "Re Pág",
  PageDown: "Av Pág",
  ArrowUp: "Flecha arriba",
  ArrowDown: "Flecha abajo",
  ArrowLeft: "Flecha izquierda",
  ArrowRight: "Flecha derecha",
  NumpadAdd: "Tecla numérica +",
  NumpadSubtract: "Tecla numérica -",
  NumpadMultiply: "Tecla numérica *",
  NumpadDivide: "Tecla numérica /",
  NumpadDecimal: "Tecla numérica .",
  Backquote: "`",
  IntlBackslash: "<",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
});

/** Subconjunto de `navigator.keyboard.getLayoutMap()` que se usa. */
export interface LayoutMap {
  get(code: string): string | undefined;
}

function keyLabel(key: string, layoutMap?: LayoutMap): string {
  if (/^[A-Z]$/.test(key)) return key;
  const fromLayout = layoutMap?.get(key);
  if (fromLayout !== undefined && fromLayout !== "") {
    return fromLayout.length === 1 ? fromLayout.toUpperCase() : fromLayout;
  }
  const digit = /^Digit([0-9])$/.exec(key);
  if (digit) return digit[1] as string;
  const numpad = /^Numpad([0-9])$/.exec(key);
  if (numpad) return `Tecla numérica ${numpad[1]}`;
  return NAMES[key] ?? key;
}

/** Texto visible en español: «Ctrl+Mayús+I», «Retroceso», «Tecla numérica +»... */
export function formatBinding(binding: Binding, layoutMap?: LayoutMap): string {
  const parts: string[] = [];
  if (binding.ctrl) parts.push("Ctrl");
  if (binding.alt) parts.push("Alt");
  if (binding.shift) parts.push("Mayús");
  parts.push(keyLabel(binding.key, layoutMap));
  return parts.join("+");
}

/**
 * Coincidencia y resolución de atajos (sprint 30, T4). Sin DOM.
 */

import { canonicalKey, type KeyLike } from "./keys";
import {
  type Binding,
  type Context,
  SHORTCUT_ACTIONS,
  type ShortcutBindings,
  type ShortcutDef,
  type ShortcutPair,
} from "./registry";

export interface ActiveContext {
  /** Contextos activos, de más a menos específico (`["chatInput", "world"]`). */
  readonly active: readonly Context[];
  /** El foco está en un campo de texto. */
  readonly typing: boolean;
}

/** Combinación que representa la pulsación; `null` si es solo un modificador o lleva `Meta`. */
export function eventToBinding(e: KeyLike): Binding | null {
  if (e.metaKey) return null;
  const key = canonicalKey(e);
  if (key === null) return null;
  return { key, ctrl: e.ctrlKey, shift: e.shiftKey, alt: e.altKey };
}

/** Los tres modificadores exactos; `Meta` nunca coincide. */
export function matchBinding(e: KeyLike, binding: Binding | null): boolean {
  if (binding === null) return false;
  const pressed = eventToBinding(e);
  return pressed !== null && sameBinding(pressed, binding);
}

export function sameBinding(a: Binding | null, b: Binding | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.key === b.key &&
    a.ctrl === b.ctrl &&
    a.shift === b.shift &&
    a.alt === b.alt
  );
}

const TEXT_KEY = /^(?:[A-Z]|Digit[0-9]|Space)$/;

/** Una combinación que escribe un carácter: letra, dígito o espacio sin Ctrl ni Alt. */
function typesText(b: Binding): boolean {
  return !b.ctrl && !b.alt && TEXT_KEY.test(b.key);
}

/** Prioridad: contextos específicos por orden de `active`, luego `all`, luego `world`. */
function rank(action: ShortcutDef, active: readonly Context[]): number {
  if (action.context === "all") return 1000;
  if (action.context === "world") return 2000;
  return active.indexOf(action.context);
}

/**
 * Acción que dispara la pulsación o `null`. Solo cuentan las acciones cuyo contexto está activo
 * (`all` siempre) y, con el foco en un campo de texto, las `whileTyping` cuyo atajo no escribe un
 * carácter. Un id ausente de `shortcuts` usa su atajo por defecto.
 */
export function resolveAction(
  e: KeyLike,
  ctx: ActiveContext,
  shortcuts: ShortcutBindings,
): string | null {
  const pressed = eventToBinding(e);
  if (pressed === null) return null;
  let best: { id: string; rank: number } | null = null;
  for (const action of SHORTCUT_ACTIONS) {
    if (action.context !== "all" && !ctx.active.includes(action.context)) {
      continue;
    }
    if (ctx.typing && (!action.whileTyping || typesText(pressed))) continue;
    const pair: ShortcutPair = shortcuts[action.id] ?? action.defaults;
    if (!sameBinding(pressed, pair.main) && !sameBinding(pressed, pair.alt)) {
      continue;
    }
    const r = rank(action, ctx.active);
    if (best === null || r < best.rank) best = { id: action.id, rank: r };
  }
  return best === null ? null : best.id;
}

/**
 * Despachador de atajos del juego (sprint 30, T4). Un `keydown` en fase de burbuja sobre `window`
 * (los de Héroes van en captura, sprint 19) y un `keyup` para las acciones de «mantener». Si una
 * acción coincide y tiene manejador (`useShortcut`), hace `preventDefault` y lo llama; si no, la
 * tecla sigue su curso. Los atajos vigentes y el contexto los inyecta quien lo monta (el almacén
 * de ajustes es de T3).
 */

import {
  type ActiveContext,
  resolveAction,
  SHORTCUT_ACTIONS,
  type ShortcutBindings,
} from "@dc/game-core";
import {
  getShortcutHandler,
  isShortcutRecording,
  type ShortcutEntry,
} from "@dc/ui";

export type DispatcherContext = ActiveContext;

export interface ShortcutDispatcherOptions {
  readonly getShortcuts: () => ShortcutBindings;
  readonly getContext: () => DispatcherContext;
  readonly target?: Window;
}

const HOLD = new Set(SHORTCUT_ACTIONS.filter((a) => a.hold).map((a) => a.id));

/** El foco (o el origen del evento) está en un campo donde se escribe. */
export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (el === null || typeof el.tagName !== "string") return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || el.isContentEditable === true;
}

/** Engancha el despachador; devuelve la función que lo quita. */
export function attachShortcutDispatcher(
  opts: ShortcutDispatcherOptions,
): () => void {
  const win = opts.target ?? window;
  /** Acciones de «mantener» pulsadas: `code` → entrada y último evento. */
  const held = new Map<string, { entry: ShortcutEntry }>();

  const onKeyDown = (e: Event): void => {
    const ev = e as KeyboardEvent;
    // La pestaña Atajos está grabando una combinación: la tecla es para la grabación.
    if (isShortcutRecording()) return;
    // Una tecla que un campo o un panel ya atendió (y marcó con `preventDefault`) no se reparte.
    if (ev.defaultPrevented) return;
    const base = opts.getContext();
    const ctx: DispatcherContext = {
      active: base.active,
      typing: base.typing || isTypingTarget(ev.target),
    };
    const id = resolveAction(ev, ctx, opts.getShortcuts());
    if (id === null) return;
    const entry = getShortcutHandler(id);
    if (entry === undefined) return;
    if (entry.context !== undefined && entry.context !== "all") {
      if (!ctx.active.includes(entry.context)) return;
    }
    if (HOLD.has(id)) {
      // La repetición automática del teclado no vuelve a disparar.
      if (ev.repeat || held.has(ev.code)) {
        ev.preventDefault();
        return;
      }
      held.set(ev.code, { entry });
    }
    // `false` = no atendida: la tecla sigue su curso (no se cancela la acción por defecto).
    if (entry.handler(ev) !== false) ev.preventDefault();
  };

  const release = (code: string, ev: KeyboardEvent): void => {
    const h = held.get(code);
    if (h === undefined) return;
    held.delete(code);
    h.entry.onRelease?.(ev);
  };

  const onKeyUp = (e: Event): void => {
    const ev = e as KeyboardEvent;
    release(ev.code, ev);
  };

  const onBlur = (): void => {
    for (const [code, h] of [...held]) {
      held.delete(code);
      h.entry.onRelease?.(new KeyboardEvent("keyup", { code }));
    }
  };

  win.addEventListener("keydown", onKeyDown);
  win.addEventListener("keyup", onKeyUp);
  win.addEventListener("blur", onBlur);
  return () => {
    win.removeEventListener("keydown", onKeyDown);
    win.removeEventListener("keyup", onKeyUp);
    win.removeEventListener("blur", onBlur);
  };
}

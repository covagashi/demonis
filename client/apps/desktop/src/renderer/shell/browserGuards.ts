/**
 * Lo que el navegador haría por su cuenta en mitad de la partida (sprint 39, T1 y T4). Inofensivo
 * en Electron, que no tiene menú contextual ni historial.
 *
 * - Clic derecho: el menú del navegador solo sale en un campo de texto o sobre texto seleccionado
 *   (copiar del chat); en el resto, el clic derecho es del juego.
 * - `Alt+←` y `Alt+→` fuera de un campo (atrás y adelante en Chromium y Firefox) y los botones
 *   laterales del ratón: sacarían al jugador de la página.
 */

import type { SessionRegistry } from "../session/registry";
import { isTypingTarget } from "../shortcuts/ShortcutDispatcher";

type GuardTarget = Pick<Window, "addEventListener" | "removeEventListener"> & {
  getSelection(): Selection | null;
};

/** El menú del navegador tiene sentido aquí: campo de texto o texto seleccionado bajo el puntero. */
export function allowsNativeMenu(
  target: EventTarget | null,
  selection: Selection | null,
): boolean {
  if (isTypingTarget(target)) return true;
  if (selection === null || selection.isCollapsed) return false;
  if (selection.toString().trim() === "") return false;
  if (!(target instanceof Node)) return false;
  for (let i = 0; i < selection.rangeCount; i++) {
    if (selection.getRangeAt(i).intersectsNode(target)) return true;
  }
  return false;
}

/** `Alt+←`/`Alt+→` sin otros modificadores y fuera de un campo (en macOS es saltar palabra). */
export function isHistoryKey(e: KeyboardEvent): boolean {
  return (
    e.altKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.shiftKey &&
    (e.code === "ArrowLeft" || e.code === "ArrowRight") &&
    !isTypingTarget(e.target)
  );
}

/** Botones laterales del ratón (atrás = 3, adelante = 4). */
const HISTORY_BUTTONS: ReadonlySet<number> = new Set([3, 4]);

/** Menú contextual. Devuelve la baja. */
export function attachContextMenuGuard(win: GuardTarget = window): () => void {
  const onContextMenu = (e: Event): void => {
    if (!allowsNativeMenu(e.target, win.getSelection())) e.preventDefault();
  };
  win.addEventListener("contextmenu", onContextMenu);
  return () => win.removeEventListener("contextmenu", onContextMenu);
}

/**
 * Teclas y botones de historial. Se engancha después del despachador de atajos: si un atajo del
 * juego o de Héroes usa `Alt+←`, lo atiende antes (el despachador ignora lo ya cancelado).
 */
export function attachHistoryGuard(win: GuardTarget = window): () => void {
  const onKeyDown = (e: Event): void => {
    if (isHistoryKey(e as KeyboardEvent)) e.preventDefault();
  };
  const onMouseUp = (e: Event): void => {
    if (HISTORY_BUTTONS.has((e as MouseEvent).button)) e.preventDefault();
  };
  win.addEventListener("keydown", onKeyDown);
  win.addEventListener("mouseup", onMouseUp);
  return () => {
    win.removeEventListener("keydown", onKeyDown);
    win.removeEventListener("mouseup", onMouseUp);
  };
}

/** Alguna sesión está entrando en el mundo o dentro: cerrar la pestaña la desconectaría. */
export function hasOpenGame(
  registry: Pick<SessionRegistry, "ids" | "get">,
): boolean {
  return registry.ids().some((id) => {
    const phase = registry.get(id)?.getState().phase;
    return phase === "entering" || phase === "world";
  });
}

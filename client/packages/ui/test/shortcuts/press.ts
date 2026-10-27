import { getShortcutHandler } from "../../src/shortcuts/useShortcut";

/**
 * Simula lo que hace el despachador de la app: llama al manejador vigente de la acción. Devuelve
 * `false` si el manejador dejó la tecla sin atender (o no hay manejador), `true` en otro caso.
 */
export function pressShortcut(
  actionId: string,
  init: KeyboardEventInit = {},
  target?: Element,
): boolean {
  const entry = getShortcutHandler(actionId);
  if (entry === undefined) return false;
  const event = new KeyboardEvent("keydown", { bubbles: true, ...init });
  if (target !== undefined) {
    Object.defineProperty(event, "target", { value: target });
  }
  return entry.handler(event) !== false;
}

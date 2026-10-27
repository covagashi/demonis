/**
 * Atajos del mundo (sprint 30, T6b): `showTriggers`, `escape` (salir del modo hechizo o arma),
 * `passTurn` y `weaponAttack`. Los registra `WorldHost` mientras tiene la entrada del mundo y
 * sustituyen a las teclas fijas (`A`, `Esc`, `F1`) que atendía `WorldInput.keyDown`.
 */

import { registerShortcutHandler } from "@dc/ui";

import { fightCommands } from "../fight/fightUi";
import type { WorldInputHandle } from "./WorldInput";

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
}

/** Registra los manejadores; devuelve la función que los quita. */
export function registerWorldShortcuts(
  input: Pick<WorldInputHandle, "showTriggers" | "cancelMode">,
): () => void {
  const offs = [
    registerShortcutHandler("showTriggers", () => input.showTriggers(), {
      context: "world",
    }),
    // `Esc` en un campo es del campo; si no hay modo que cancelar, la tecla sigue su curso.
    registerShortcutHandler(
      "escape",
      (e) => (isEditable(e.target) ? false : input.cancelMode()),
      { context: "all" },
    ),
    // El `Espacio` alternativo lo atiende `WorldInput` al soltarlo (paneo del sprint 12).
    registerShortcutHandler(
      "passTurn",
      (e) => {
        if (e.code === "Space") return false;
        fightCommands.passTurn();
      },
      { context: "world" },
    ),
    registerShortcutHandler(
      "weaponAttack",
      () => fightCommands.toggleWeapon(),
      {
        context: "world",
      },
    ),
  ];
  return () => {
    for (const off of offs) off();
  };
}

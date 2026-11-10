/**
 * Atajos del mundo (sprint 30, T6b): `showTriggers`, `escape` (salir del modo hechizo o arma),
 * `passTurn`, `weaponAttack` y `showCell` (sprint 50). Los registra `WorldHost` mientras tiene la entrada del mundo y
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
  input: Pick<WorldInputHandle, "showTriggers" | "cancelMode" | "armSpacePass">,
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
    // `Espacio` (alternativo por defecto) pasa el turno al soltarlo sin arrastrar (paneo del sprint
    // 12): aquí solo se arma y `WorldInput` decide en el `keyup`. Si el jugador quita `Espacio` de
    // `passTurn`, el despachador ya no llega aquí y el `Espacio` solo panea.
    registerShortcutHandler(
      "passTurn",
      (e) => {
        if (e.code === "Space") {
          input.armSpacePass();
          return false;
        }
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
    registerShortcutHandler("showCell", () => fightCommands.showCell(), {
      context: "world",
    }),
  ];
  return () => {
    for (const off of offs) off();
  };
}

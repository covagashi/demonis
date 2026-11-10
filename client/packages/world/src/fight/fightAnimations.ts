/**
 * Opción «animaciones de pelea» (`combat.fightAnimations`, sprint 51, H46): sin ella se quitan de
 * la cola los efectos de hechizo con su animación del lanzador, el aviso de golpe crítico y las
 * animaciones de golpe y muerte, lo mismo que el Flash con `isSkippingFightAnimations`
 * (`OptionsManager.as:195-199`; `GameActions.as:441,500`; `GameActionsEx.as:440,457,528`;
 * `PlayableCharacter.as:66`). Los números, los deslizamientos y las bajas siguen.
 */

import type { FxCommand } from "../types";

const SKIPPED_ANIMS = new Set(["die", "hit"]);

export function withoutFightAnimations(
  commands: readonly FxCommand[],
): FxCommand[] {
  return commands.filter((cmd) => {
    switch (cmd.kind) {
      case "spell":
      case "visual":
        return false;
      case "casterAnim":
        return !SKIPPED_ANIMS.has(cmd.anim.toLowerCase());
      case "extraClip":
        return cmd.clip !== "critical";
      default:
        return true;
    }
  });
}

/**
 * Ajustes de pelea de la vista (sprint 30, T6a): sustituyen a `hud/fightSettings.ts`. Salen de
 * `settings.combat` del almacén de ajustes y se aplican en caliente.
 */

import { deriveFightSettings, type FightSettings } from "@dc/game-core";
import { useSettings } from "@dc/ui";

/**
 * `fighterCount` es el número de luchadores de la pelea en curso; sin él, el modo Criaturas solo
 * mira `combat.creaturesMode > 0` (los consumidores que no tienen la pelea a mano).
 */
export function useFightSettings(fighterCount?: number): FightSettings {
  return deriveFightSettings(useSettings().combat, fighterCount);
}

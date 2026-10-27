/**
 * Ajustes de pelea de la vista a partir de `settings.combat` (sprint 30, T6a). Puro.
 */

import type { CombatSettings } from "../settings/schema";
import type { FightSettings } from "./settings";

/**
 * - `resultMode`: `lightEndFight ? "compact" : "full"`.
 * - `creatures`: `creaturesMode > 0` y, si se conoce el número de luchadores, al menos
 *   `creaturesMode` de ellos (`DemonisFightCreatures`, umbral del sprint 30).
 * - `advancedLos`: `highlightTargets`.
 */
export function deriveFightSettings(
  combat: CombatSettings,
  fighterCount?: number,
): FightSettings {
  const threshold = combat.creaturesMode;
  return {
    resultMode: combat.lightEndFight ? "compact" : "full",
    creatures:
      threshold > 0 &&
      (fighterCount === undefined || fighterCount >= threshold),
    advancedLos: combat.highlightTargets,
    selfCastKey: combat.selfCastKey,
    showMoveRange: combat.showMoveRange,
  };
}

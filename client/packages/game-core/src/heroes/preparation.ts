/**
 * Respaldo por comandos `.groupe` → `.tp` → `.maitre` (sprint 20, T10;
 * `Demonis/03-retro/heroes/team-preparation.cjs`, `command/CommandPlayer.java`). Firma congelada
 * por T1 (`docs/heroes.md` §11). Un comando enviado no es una confirmación.
 */

import type { TeamPreparation, TeamPreparationOptions } from "./types";

export function createTeamPreparation(
  _options: TeamPreparationOptions,
): TeamPreparation {
  throw new Error("not implemented");
}

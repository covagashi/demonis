/**
 * Planificador «Preparar la selección» (sprint 20, T6; `Demonis/03-retro/heroes/team-actions.cjs`,
 * clase `TeamActions`). Firma congelada por T1 (`docs/heroes.md` §11). Un plan a la vez (I11),
 * identidad capturada por héroe (I10), nunca repite nada (I9).
 */

import type {
  PlanAction,
  PlanKind,
  TeamPlanner,
  TeamPlannerOptions,
} from "./types";

/** Etapas de cada tipo de plan (`team-actions.cjs`): las cinco de `prepare` o una o dos. */
export function planStages(
  kind: PlanKind,
  loot: boolean,
): readonly PlanAction[] {
  switch (kind) {
    case "prepare":
      return [
        "group",
        "travel",
        "unfollow",
        "follow",
        loot ? "loot-on" : "loot-off",
      ];
    case "follow":
      return ["unfollow", "follow"];
    case "group":
      return ["group"];
    case "travel":
      return ["travel"];
  }
}

export function createTeamPlanner(_options: TeamPlannerOptions): TeamPlanner {
  throw new Error("not implemented");
}

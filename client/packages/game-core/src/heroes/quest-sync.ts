/**
 * Reenvío de los tickets `YHQ` de la principal a las secundarias (sprint 20, T10;
 * `feature/heroes/HeroQuestSync.java`, `Demonis/03-retro/heroes/quest-sync.cjs`). Firma
 * congelada por T1 (`docs/heroes.md` §11). Un ticket se reenvía una sola vez por sesión.
 */

import type { QuestSync, QuestSyncOptions } from "./types";

export function createQuestSync(_options: QuestSyncOptions): QuestSync {
  throw new Error("not implemented");
}

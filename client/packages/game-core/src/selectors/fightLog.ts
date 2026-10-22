/**
 * Mensajes de pelea en el chat (sprint 18, T2; `addFightEventMessage` del Flash). Firma congelada
 * por T1 (`docs/fight-ui.md` §7 y §10).
 */

import type { ChatLine } from "../chat/types";
import type { LangData } from "../lang/types";
import type { FightEvent } from "../state/fight";
import type { SessionState } from "../state/types";

/** Línea de pelea sin `id`: el registro de la app (T5) le da uno al guardarla. */
export type FightLogLine = Omit<ChatLine, "id">;

/**
 * Líneas `kind: "fight"` (canal `"i"`, color `--c-chat-info`) de `events`, en orden, con las
 * claves de lang del sprint (`LOST_LP`, `WIN_LP`, `DIE`, `HAS_LAUNCH_SPELL`...) y los nombres
 * resueltos con `state` (actores) y `lang` (monstruos, hechizos, estados). `at` = `FightEvent.at`.
 * Los eventos sin mensaje no dan línea.
 */
export function fightLogLines(
  _events: readonly FightEvent[],
  _state: SessionState,
  _lang: LangData,
): FightLogLine[] {
  throw new Error("sprint 18 T2: sin implementar");
}

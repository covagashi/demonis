/**
 * Visibilidad del botón `.fouiller` (sprint 29 T4). Se ve en cualquier mapa de la isla de Frigost o
 * mientras el diario tenga una misión de Frigost en curso (ids 530 a 778, `QuestNativeBridge.java:
 * 120-131`, relativo a `02-game/src/`).
 *
 * El lang es no tiene «superárea» de Frigost: `lang.maps.MA.sua` solo trae el continente (0) y la
 * zona de salida (3), y todas las subáreas de la isla (800 a 837 y 1100 a 1136) cuelgan del área 48.
 * Por eso se decide por el área: `MA.m[mapa].sa` y `MA.sa[subárea].a === 48`.
 */

import { langSlot } from "../lang/slot";
import type { LangData } from "../lang/types";
import type { QuestsState } from "../state/quests";

/** Área de Frigost en `lang.maps.MA.sa[...].a`. */
export const FRIGOST_AREA_ID = 48;
/** Rango de ids de las misiones de Frigost (207 misiones). */
export const FRIGOST_QUEST_MIN = 530;
export const FRIGOST_QUEST_MAX = 778;

/** El mapa `mapId` pertenece a la isla de Frigost según el lang. */
export function isFrigostMap(mapId: number | null, lang: LangData): boolean {
  if (mapId === null) return false;
  const sa = langSlot(lang, "maps", "MA", "m", String(mapId), "sa");
  if (typeof sa !== "number") return false;
  return (
    langSlot(lang, "maps", "MA", "sa", String(sa), "a") === FRIGOST_AREA_ID
  );
}

/** Hay una misión de Frigost en curso en la última lista `QL`. */
export function hasFrigostQuestRunning(quests: QuestsState): boolean {
  return (
    quests.list?.some(
      (q) => !q.done && q.id >= FRIGOST_QUEST_MIN && q.id <= FRIGOST_QUEST_MAX,
    ) === true
  );
}

/** El botón `.fouiller` debe verse. */
export function selectFrigostSearchVisible(
  mapId: number | null,
  quests: QuestsState,
  lang: LangData,
): boolean {
  return isFrigostMap(mapId, lang) || hasFrigostQuestRunning(quests);
}

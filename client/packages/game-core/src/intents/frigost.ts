/**
 * Intenciones de Frigost (sprint 29). `searchSpot` es `.fouiller`: el comando de chat que registra
 * las muestras y citas de las misiones de Frigost en el mapa actual
 * (`command/CommandPlayer.java:54`, `feature/frigost/quests/FrigostQuestRuntime.java:256-302`,
 * relativos a `02-game/src/`). Con el formato normal de `say` (`BM*|.fouiller|`) el servidor lo
 * reconoce (T1; el Kotlin parte con `split("\\|", 3)`), así que no hace falta ninguna variante
 * "raw" de la cola. Pasa por la cola de comandos del sprint 27 (antiflood de 500 ms).
 *
 * Respuesta por `cs`: «Búsqueda terminada : n acción(es)…» deja el diario viejo
 * (`state/quests.ts`).
 */

import type { SessionState } from "../state/types";
import { runCommandIntent } from "./commands";
import type { IntentOutcome, SearchSpotIntent } from "./types";

/** Texto del comando, sin `BM*|` ni `|` final. */
export const SEARCH_SPOT_COMMAND = ".fouiller";
/** Un `.fouiller` pendiente sustituye a otro. */
export const SEARCH_SPOT_KEY = "frigost.fouiller";

export function searchSpotIntent(
  state: SessionState,
  _intent: SearchSpotIntent,
  now: number,
): IntentOutcome {
  return runCommandIntent(
    state,
    { type: "runCommand", text: SEARCH_SPOT_COMMAND, key: SEARCH_SPOT_KEY },
    now,
  );
}

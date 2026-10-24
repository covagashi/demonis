/**
 * Intenciones de Prestigio (sprint 28 T2). Fuente: `feature/prestige/PrestigeRuntime.java:45-48`
 * (relativa a `02-game/src/`): el servidor ignora en silencio una petición a menos de 300 ms de la
 * anterior, así que las dos intenciones salen por el efecto `sendSpaced` con un hueco de 350 ms por
 * sesión (`session/spacedSend.ts`). Pedir el Prestigio no abre ninguna ventana: `ZPR|S` llega
 * también sin pedirlo.
 */

import { out } from "@dc/protocol";

import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  IntentOutcome,
  PrestigeOpenIntent,
  PrestigeRefreshIntent,
} from "./types";

/** Separación mínima entre dos `YPR` de una sesión (300 ms del servidor más margen). */
export const PRESTIGE_REQUEST_GAP_MS = 350;
/** Clave de separación compartida por `YPR|OPEN` y `YPR|STATE`. */
export const PRESTIGE_REQUEST_KEY = "prestige";

function request(state: SessionState, open: boolean): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  return {
    result: { ok: true },
    state,
    effects: [
      {
        type: "sendSpaced",
        key: PRESTIGE_REQUEST_KEY,
        line: out.demonis.prestige(open),
        gapMs: PRESTIGE_REQUEST_GAP_MS,
        ...(open ? {} : { weak: true }),
      },
    ],
  };
}

/** `YPR|OPEN`: estado y catálogo. */
export function prestigeOpenIntent(
  state: SessionState,
  _intent: PrestigeOpenIntent,
  _now: number,
): IntentOutcome {
  return request(state, true);
}

/** `YPR|STATE`: solo el estado. */
export function prestigeRefreshIntent(
  state: SessionState,
  _intent: PrestigeRefreshIntent,
  _now: number,
): IntentOutcome {
  return request(state, false);
}

/**
 * Intenciones de zaap y zaapi (sprint 24 T2). Fuentes relativas a `02-game/src/`: `WU` y `Wu`
 * (`game/GameClient.java:10130,10133,10149-10183`), `WV` y `Wv` (`:10117,10120,10171-10177`).
 * El servidor calla si no hay kamas, si es el mapa actual o si el zaap no se conoce
 * (`client/Player.java:5642-5655`): se rechaza en local y se vigila el silencio con
 * `ZAAP_SILENCE_TIMEOUT_MS` (`movement/scheduler.ts`).
 */

import { out } from "@dc/protocol";

import { withZaap } from "../reducers/zaap";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  CloseZaapIntent,
  IntentOutcome,
  UseZaapIntent,
  UseZaapiIntent,
} from "./types";

function travel(
  state: SessionState,
  kind: "zaap" | "zaapi",
  mapId: number,
  now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (state.fight !== null) return refuse(state, "fight");
  const zaap = state.world.zaap;
  if (zaap === null || zaap.kind !== kind) return refuse(state, "notFound");
  if (!Number.isSafeInteger(mapId)) return refuse(state, "invalid");
  const entry = zaap.entries.find((e) => e.mapId === mapId);
  if (entry === undefined) return refuse(state, "notFound");
  if (zaap.pending !== null) return refuse(state, "busy");
  if (mapId === zaap.currentMapId) return refuse(state, "current");
  if (entry.cost > state.inventory.kamas) return refuse(state, "kamas");
  return {
    result: { ok: true },
    state: withZaap(state, {
      ...zaap,
      pending: mapId,
      pendingAt: now,
      error: null,
    }),
    effects: [
      {
        type: "send",
        line: kind === "zaap" ? out.zaap.use(mapId) : out.zaap.useZaapi(mapId),
      },
    ],
  };
}

export function useZaapIntent(
  state: SessionState,
  intent: UseZaapIntent,
  now: number,
): IntentOutcome {
  return travel(state, "zaap", intent.mapId, now);
}

export function useZaapiIntent(
  state: SessionState,
  intent: UseZaapiIntent,
  now: number,
): IntentOutcome {
  return travel(state, "zaapi", intent.mapId, now);
}

/** `WV` o `Wv` según el tipo de ventana; la ventana se cierra al llegar la confirmación. */
export function closeZaapIntent(
  state: SessionState,
  _intent: CloseZaapIntent,
  _now: number,
): IntentOutcome {
  const zaap = state.world.zaap;
  if (zaap === null) return refuse(state, "notFound");
  return {
    result: { ok: true },
    state,
    effects: [
      {
        type: "send",
        line: zaap.kind === "zaap" ? out.zaap.close() : out.zaap.closeZaapi(),
      },
    ],
  };
}

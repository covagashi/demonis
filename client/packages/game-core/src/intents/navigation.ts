/**
 * Intenciones de navegación de Demonis (sprint 29 T3): `edgeQuery` (`YEQ`), `edgeGo` (`YED`),
 * `autopilotTo` (`YAP`) y `autopilotCancel` (`YAC`). Fuentes relativas a `02-game/src/`:
 * `game/GameClient.java:415-431` (`YAC`), `451-467` (`YAP`), `469-475` (`YED`), `477-479` (`YEQ`).
 * Todas son de fuera de pelea. `YEQ` también se manda sola al terminar la carga de un mapa
 * (`session/autoReplies.ts`): el servidor no manda `YEM` por su cuenta.
 */

import { out } from "@dc/protocol";

import type { LangData } from "../lang/types";
import { selectMapInfo } from "../selectors/hud";
import { startAutopilot, stopAutopilot } from "../state/navigation";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  AutopilotCancelIntent,
  AutopilotToIntent,
  EdgeGoIntent,
  EdgeQueryIntent,
  IntentOutcome,
} from "./types";

function world(state: SessionState): IntentOutcome | null {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (state.fight !== null) return refuse(state, "fight");
  return null;
}

/** `YEQ`: pide las salidas de borde; responde `YEM`. */
export function edgeQueryIntent(
  state: SessionState,
  _intent: EdgeQueryIntent,
  _now: number,
): IntentOutcome {
  const blocked = world(state);
  if (blocked !== null) return blocked;
  if (state.map === null) return refuse(state, "noMap");
  return {
    result: { ok: true },
    state,
    effects: [{ type: "send", line: out.demonis.edgeQuery() }],
  };
}

/** `YED|<dir>`: solo si el último `YEM` del mapa actual ofrece esa dirección. Activa el Autopilot. */
export function edgeGoIntent(
  state: SessionState,
  intent: EdgeGoIntent,
  now: number,
): IntentOutcome {
  const blocked = world(state);
  if (blocked !== null) return blocked;
  const edges = state.demonis.edges;
  if (
    edges === null ||
    edges.mapId !== state.map?.id ||
    !edges.exits.some((exit) => exit.dir === intent.dir)
  ) {
    return refuse(state, "notFound");
  }
  return {
    result: { ok: true },
    state: startAutopilot(state, null, now),
    effects: [{ type: "send", line: out.demonis.edgeGo(intent.dir) }],
  };
}

/**
 * `YAP|x|y`: Autopilot hacia las coordenadas del mapa (admite negativos). Rechaza coordenadas que
 * no sean enteros seguros (`invalid`) y las del mapa donde ya está (`current`, solo si el lang
 * conoce el mapa actual).
 */
export function autopilotToIntent(
  state: SessionState,
  intent: AutopilotToIntent,
  now: number,
  lang: LangData,
): IntentOutcome {
  const blocked = world(state);
  if (blocked !== null) return blocked;
  if (!Number.isSafeInteger(intent.x) || !Number.isSafeInteger(intent.y)) {
    return refuse(state, "invalid");
  }
  const here = selectMapInfo(state, lang);
  if (here !== null && here.x === intent.x && here.y === intent.y) {
    return refuse(state, "current");
  }
  return {
    result: { ok: true },
    state: startAutopilot(state, { x: intent.x, y: intent.y }, now),
    effects: [
      { type: "send", line: out.demonis.autopilotTo(intent.x, intent.y) },
    ],
  };
}

/** `YAC`: solo con el Autopilot activo (el servidor no responde). */
export function autopilotCancelIntent(
  state: SessionState,
  _intent: AutopilotCancelIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (!state.demonis.autopilot.active) return refuse(state, "invalid");
  return {
    result: { ok: true },
    state: stopAutopilot(state),
    effects: [{ type: "send", line: out.demonis.autopilotCancel() }],
  };
}

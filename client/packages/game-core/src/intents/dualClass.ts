/**
 * Intenciones de doble clase (sprint 28 T2). Fuente: `game/GameClient.java:482-505` y
 * `feature/dualclass/DualClassManager.java` (relativas a `02-game/src/`). Elegir no comprueba el
 * combate en el servidor y quitar sí; la regla local impide las dos en pelea para no dejar el
 * grimorio a medias. Cada petición pone `pending`, que limpia el siguiente `YDC`.
 */

import { out } from "@dc/protocol";

import type { DualClassState } from "../state/dualClass";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  DualClassChooseIntent,
  DualClassQueryIntent,
  DualClassRemoveIntent,
  IntentOutcome,
} from "./types";

function ready(state: SessionState): boolean {
  return state.phase === "world" && state.character !== null;
}

function sent(
  state: SessionState,
  dualClass: DualClassState,
  pending: "choose" | "remove",
  line: string,
): IntentOutcome {
  return {
    result: { ok: true },
    state: {
      ...state,
      demonis: {
        ...state.demonis,
        dualClass: { ...dualClass, pending, error: null },
      },
    },
    effects: [{ type: "send", line }],
  };
}

/** `YDQ`. Responde `YDC`. */
export function dualClassQueryIntent(
  state: SessionState,
  _intent: DualClassQueryIntent,
  _now: number,
): IntentOutcome {
  if (!ready(state)) return refuse(state, "phase");
  return {
    result: { ok: true },
    state,
    effects: [{ type: "send", line: out.demonis.dualClassQuery() }],
  };
}

/** `YDS|<id>`: fuera de pelea, sin secundaria y con `classId` en `allowed`. */
export function dualClassChooseIntent(
  state: SessionState,
  intent: DualClassChooseIntent,
  _now: number,
): IntentOutcome {
  if (!ready(state)) return refuse(state, "phase");
  if (state.fight !== null) return refuse(state, "fight");
  const dual = state.demonis.dualClass;
  if (dual === null) return refuse(state, "unavailable");
  if (dual.pending !== null) return refuse(state, "busy");
  if (
    dual.secondary !== 0 ||
    typeof intent.classId !== "number" ||
    !dual.allowed.includes(intent.classId)
  ) {
    return refuse(state, "invalid");
  }
  return sent(
    state,
    dual,
    "choose",
    out.demonis.dualClassChoose(intent.classId),
  );
}

/** `YDR`: fuera de pelea y con secundaria. */
export function dualClassRemoveIntent(
  state: SessionState,
  _intent: DualClassRemoveIntent,
  _now: number,
): IntentOutcome {
  if (!ready(state)) return refuse(state, "phase");
  if (state.fight !== null) return refuse(state, "fight");
  const dual = state.demonis.dualClass;
  if (dual === null) return refuse(state, "unavailable");
  if (dual.pending !== null) return refuse(state, "busy");
  if (dual.secondary === 0) return refuse(state, "invalid");
  return sent(state, dual, "remove", out.demonis.dualClassRemove());
}

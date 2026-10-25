/**
 * Intenciones de Gladiatrool (sprint 29 T6). Fuente: `feature/gladiatrool/GladiaProtocol.java:18-39`
 * y `GladiaRuntime.java:136, 400-420, 528-545` (relativas a `02-game/src/`).
 *
 * - `gladiaAction`: `YGA|<acción>|<idPetición>|<revisión>|<arg>|<hueco>` con la `revision` de la
 *   última vista. Deja `awaiting` abierto: la sesión cierra la puerta de salida
 *   (`session/outboundGate.ts`) hasta el siguiente `YGS`, un `cs` «Gladiatrool : …» o la baja.
 * - `gladiaView`: `YGA|view`; el servidor ignora en silencio más de una cada 250 ms
 *   (`GladiaProtocol.java:21`), así que sale por `sendSpaced` con 300 ms de hueco.
 * - `gladiaExit`: `YGA|exit`, fuera de combate (`GladiaRuntime.exit`).
 */

import { out } from "@dc/protocol";
import { setGladiaAwaiting } from "../state/gladiatrool";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  GladiaActionIntent,
  GladiaExitIntent,
  GladiaViewIntent,
  IntentOutcome,
} from "./types";

/** Separación mínima entre dos `YGA|view` (250 ms del servidor más margen). */
export const GLADIA_VIEW_GAP_MS = 300;
/** Clave de separación de `YGA|view` (compartida con los reintentos de la sesión). */
export const GLADIA_VIEW_KEY = "gladia-view";
/** Hueco mínimo y máximo que acepta el servidor (`GladiaProtocol.java:25`). */
export const GLADIA_SLOT_MIN = -2;
export const GLADIA_SLOT_MAX = 3;
/** Longitud máxima de `arg` (`GladiaProtocol.java:25`). */
export const GLADIA_ARG_MAX = 120;

const ACTION_RE = /^[a-z]{1,20}$/;
const REQUEST_ID_RE = /^[A-Za-z0-9_-]{8,80}$/;

function inWorld(state: SessionState): boolean {
  return state.phase === "world" && state.character !== null;
}

/** `YGA|view` con separación mínima; no abre ninguna ventana. */
export function gladiaViewIntent(
  state: SessionState,
  _intent: GladiaViewIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  return {
    result: { ok: true },
    state,
    effects: [
      {
        type: "sendSpaced",
        key: GLADIA_VIEW_KEY,
        line: out.demonis.gladiaView(),
        gapMs: GLADIA_VIEW_GAP_MS,
      },
    ],
  };
}

/** `YGA|exit`: abandona la partida; el servidor lo rechaza en combate, el cliente también. */
export function gladiaExitIntent(
  state: SessionState,
  _intent: GladiaExitIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (state.fight !== null) return refuse(state, "fight");
  return {
    result: { ok: true },
    state,
    effects: [{ type: "send", line: out.demonis.gladiaExit() }],
  };
}

/** Transacción `YGA|<acción>|…`: valida el contexto, envía y abre `awaiting`. */
export function gladiaActionIntent(
  state: SessionState,
  intent: GladiaActionIntent,
  now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  const g = state.demonis.gladiatrool;
  if (g.awaiting !== null) return refuse(state, "gladiatroolPending");
  if (g.view === null) return refuse(state, "unavailable");
  const slot = intent.slot ?? 0;
  if (
    !Number.isInteger(slot) ||
    slot < GLADIA_SLOT_MIN ||
    slot > GLADIA_SLOT_MAX
  ) {
    return refuse(state, "slot");
  }
  const arg = intent.arg ?? "";
  if (typeof arg !== "string") return refuse(state, "invalid");
  if (arg.length > GLADIA_ARG_MAX) return refuse(state, "tooLong");
  const requestId = intent.requestId;
  if (
    typeof intent.action !== "string" ||
    !ACTION_RE.test(intent.action) ||
    requestId === undefined ||
    !REQUEST_ID_RE.test(requestId) ||
    arg.includes("|")
  ) {
    return refuse(state, "invalid");
  }
  let line: string;
  try {
    line = out.demonis.gladiaAction(
      intent.action,
      requestId,
      g.view.revision,
      arg,
      slot,
    );
  } catch {
    return refuse(state, "invalid");
  }
  return {
    result: { ok: true },
    state: setGladiaAwaiting(
      state,
      { requestId, action: intent.action, sentAt: now },
      { lastError: null, lastCs: null },
    ),
    effects: [{ type: "send", line }],
  };
}

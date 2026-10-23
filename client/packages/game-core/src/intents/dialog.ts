/**
 * Intenciones del diálogo con PNJ (sprint 22 T2): `talkTo` -> `DC<idActor>`, `answer` ->
 * `DR<pregunta>|<respuesta>`, `leaveDialog` -> `DV`
 * (`game/GameClient.java:2898,3001,3037-3053,3146`). Reglas locales: no en pelea ni con
 * intercambio; solo respuestas ofrecidas y sin otra pendiente.
 */

import { out } from "@dc/protocol";

import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  AnswerIntent,
  IntentOutcome,
  LeaveDialogIntent,
  TalkToIntent,
} from "./types";

function send(state: SessionState, line: string): IntentOutcome {
  return { result: { ok: true }, state, effects: [{ type: "send", line }] };
}

export function talkToIntent(
  state: SessionState,
  intent: TalkToIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (state.fight !== null) return refuse(state, "fight");
  if (!Number.isSafeInteger(intent.actorId)) return refuse(state, "invalid");
  if (
    state.dialog !== null ||
    (state.exchange !== null && state.exchange.result === undefined)
  ) {
    return refuse(state, "busy");
  }
  const kind = state.actors.get(intent.actorId)?.kind;
  if (kind !== "npc" && kind !== "collector") {
    return refuse(state, "notFound");
  }
  return send(state, out.dialog.talk(intent.actorId));
}

export function answerIntent(
  state: SessionState,
  intent: AnswerIntent,
  _now: number,
): IntentOutcome {
  const dialog = state.dialog;
  if (
    state.phase !== "world" ||
    dialog === null ||
    dialog.questionId === null
  ) {
    return refuse(state, "invalid");
  }
  if (!dialog.answers.includes(intent.answerId)) {
    return refuse(state, "invalid");
  }
  if (dialog.pending) return refuse(state, "busy");
  return {
    result: { ok: true },
    state: { ...state, dialog: { ...dialog, pending: true } },
    effects: [
      {
        type: "send",
        line: out.dialog.answer(dialog.questionId, intent.answerId),
      },
    ],
  };
}

export function leaveDialogIntent(
  state: SessionState,
  _intent: LeaveDialogIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.dialog === null) {
    return refuse(state, "invalid");
  }
  return send(state, out.dialog.leave());
}

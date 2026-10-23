/**
 * Reducer del diálogo con PNJ (sprint 22 T2): `DCK` abre, `DQ` actualiza, `DV` cierra. El `ECK`
 * de un intercambio también lo cierra (`reducers/exchange.ts`). Fuentes en
 * `protocol/packets/dialog.ts`.
 */

import type { PacketOf } from "@dc/protocol";

import type { SessionState } from "../state/types";

export function reduceDialogCreate(
  state: SessionState,
  packet: PacketOf<"dialog.create">,
): SessionState {
  const wire = state.actors.get(packet.actorId)?.wire;
  return {
    ...state,
    dialog: {
      npcActorId: packet.actorId,
      npcTemplateId: wire?.type === "npc" ? wire.templateId : null,
      questionId: null,
      args: [],
      answers: [],
      pending: true,
    },
  };
}

export function reduceDialogQuestion(
  state: SessionState,
  packet: PacketOf<"dialog.question">,
): SessionState {
  // Un `DQ` sin `DCK` previo (réplica de héroes, recaudador sin actor): se abre sin PNJ conocido.
  const base = state.dialog ?? {
    npcActorId: 0,
    npcTemplateId: null,
    questionId: null,
    args: [],
    answers: [],
    pending: true,
  };
  return {
    ...state,
    dialog: {
      ...base,
      questionId: packet.questionId,
      args: packet.args,
      answers: packet.answers,
      pending: false,
    },
  };
}

export function reduceDialogLeave(state: SessionState): SessionState {
  return state.dialog === null ? state : { ...state, dialog: null };
}

import { wireInt } from "./numbers";

/** Emisores del diálogo con PNJ (sprint 22 T2). Fuentes relativas a `02-game/src/`. */
export interface DialogOut {
  /** `DC<idActor>` (`game/GameClient.java:2898,2936-2960`). */
  talk(actorId: number): string;
  /** `DR<idPregunta>|<idRespuesta>` (`game/GameClient.java:3037-3053`). */
  answer(questionId: number, answerId: number): string;
  /** `DV` (`game/GameClient.java:3146`). */
  leave(): string;
}

export const dialog: DialogOut = Object.freeze({
  talk: (actorId: number) => `DC${wireInt(actorId, "DC.actorId")}`,
  answer: (questionId: number, answerId: number) =>
    `DR${wireInt(questionId, "DR.questionId")}|${wireInt(answerId, "DR.answerId")}`,
  leave: () => "DV",
});

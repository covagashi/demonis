import type { FamilyEntry } from "../entry";
import { int, rest } from "../fields";

/**
 * Familia `dialog` (sprint 22 T2): diálogo con PNJ (`DCK`, `DQ`, `DV`). Fuentes relativas a
 * `02-game/src/`.
 */

/** `DCK<idActor>`: el servidor acepta `DC`; el id es el del actor del mapa (negativo en PNJ). */
export interface DialogCreatePacket {
  kind: "dialog.create";
  actorId: number;
}

/**
 * `DQ<idPregunta>[;<arg1>,<arg2>...][|<idResp1>;<idResp2>...]`. Sin `|` no hay respuestas.
 */
export interface DialogQuestionPacket {
  kind: "dialog.question";
  questionId: number;
  args: string[];
  answers: number[];
}

/** `DV`: fin del diálogo (también lo manda el servidor al acabar una acción). */
export interface DialogLeavePacket {
  kind: "dialog.leave";
}

export type DialogPacket =
  | DialogCreatePacket
  | DialogQuestionPacket
  | DialogLeavePacket;

// common/SocketManager.java:1466-1470
function parseCreate(line: string): DialogCreatePacket {
  return {
    kind: "dialog.create",
    actorId: int(rest(line, "DCK"), "DCK.actorId"),
  };
}

// common/SocketManager.java:1472-1477; entity/npc/NpcQuestion.java:467-487
function parseQuestion(line: string): DialogQuestionPacket {
  const body = rest(line, "DQ");
  const bar = body.indexOf("|");
  const head = bar < 0 ? body : body.slice(0, bar);
  const tail = bar < 0 ? "" : body.slice(bar + 1);
  const semi = head.indexOf(";");
  const idText = semi < 0 ? head : head.slice(0, semi);
  const argText = semi < 0 ? "" : head.slice(semi + 1);
  return {
    kind: "dialog.question",
    questionId: int(idText, "DQ.questionId"),
    args: argText === "" ? [] : argText.split(","),
    answers:
      tail === "" ? [] : tail.split(";").map((a) => int(a, "DQ.answerId")),
  };
}

// common/SocketManager.java:1479-1484
function parseLeave(line: string): DialogLeavePacket {
  rest(line, "DV");
  return { kind: "dialog.leave" };
}

/** Entradas de la familia (`DCK`, `DQ`, `DV`). */
export const DIALOG_ENTRIES: readonly FamilyEntry<DialogPacket>[] = [
  {
    prefix: "DCK",
    kind: "dialog.create",
    source: "common/SocketManager.java:1466-1470",
    parse: parseCreate,
  },
  {
    prefix: "DQ",
    kind: "dialog.question",
    source:
      "common/SocketManager.java:1472-1477; entity/npc/NpcQuestion.java:467-487",
    parse: parseQuestion,
  },
  {
    prefix: "DV",
    kind: "dialog.leave",
    source: "common/SocketManager.java:1479-1484",
    parse: parseLeave,
  },
];

import type { FamilyEntry } from "../entry";
import { fail, int, rest } from "../fields";

/**
 * Diario de misiones nativo (sprint 29 T2): `QL` y `QS`. Fuentes relativas a `02-game/src/`:
 * `game/GameClient.java:9994-10006` (`parseQuestData`, despachado desde `:270`),
 * `common/SocketManager.java:2900-2915`, `client/Player.java:7340-7351` y `quest/Quest.java:139-178`.
 * Las misiones de Frigost (ids 530 a 778) comparten la lista con las nativas.
 */

export interface QuestListEntry {
  id: number;
  done: boolean;
}

/** `QL+<id>;<terminada 0/1>|...`; la lista vacía es `QL+`. */
export interface QuestListPacket {
  kind: "quest.list";
  quests: QuestListEntry[];
}

export interface QuestObjectiveRef {
  id: number;
  done: boolean;
}

/**
 * `QS<id>|<etapa actual>|<objetivo>,<0/1>;...|<etapa anterior>|<etapa siguiente>|<diálogo>;<params>`.
 * En el Java «objectif» es la etapa del lang (`Q.s`) y «step» el objetivo (`Q.o`); aquí
 * `currentStep`, `previousStep` y `nextStep` son etapas y `objectives` son objetivos. El
 * servidor real cierra el paquete con `;` (`Quest.java:174-176`).
 */
export interface QuestDetailPacket {
  kind: "quest.detail";
  id: number;
  currentStep: number | null;
  objectives: QuestObjectiveRef[];
  previousStep: number | null;
  nextStep: number | null;
  dialogId: number | null;
  dialogParams: string;
}

export type QuestPacket = QuestListPacket | QuestDetailPacket;

function bit(text: string | undefined, what: string): boolean {
  if (text === "0") return false;
  if (text === "1") return true;
  return fail(`${what}: se esperaba 0 o 1, llego ${JSON.stringify(text)}`);
}

function optionalInt(text: string | undefined, what: string): number | null {
  return text === undefined || text === "" ? null : int(text, what);
}

// common/SocketManager.java:2900-2905; client/Player.java:7340-7351
function parseQuestList(line: string): QuestListPacket {
  const body = rest(line, "QL");
  if (!body.startsWith("+")) fail("QL: falta el + inicial");
  const list = body.slice(1);
  if (list === "") return { kind: "quest.list", quests: [] };
  return {
    kind: "quest.list",
    quests: list.split("|").map((entry): QuestListEntry => {
      const parts = entry.split(";");
      if (parts.length !== 2) fail(`QL: entrada ${JSON.stringify(entry)}`);
      return { id: int(parts[0], "QL.id"), done: bit(parts[1], "QL.done") };
    }),
  };
}

// common/SocketManager.java:2907-2915; quest/Quest.java:139-178
function parseQuestDetail(line: string): QuestDetailPacket {
  const parts = rest(line, "QS").split("|");
  if (parts.length < 6) fail(`QS: ${parts.length} campos, se esperaban 6`);
  const objectivesText = parts[2] ?? "";
  const dialog = parts.slice(5).join("|");
  const semi = dialog.indexOf(";");
  if (semi === -1) fail("QS: falta el ; del diálogo");
  return {
    kind: "quest.detail",
    id: int(parts[0], "QS.id"),
    currentStep: optionalInt(parts[1], "QS.currentStep"),
    objectives:
      objectivesText === ""
        ? []
        : objectivesText.split(";").map((entry): QuestObjectiveRef => {
            const pair = entry.split(",");
            if (pair.length !== 2) {
              fail(`QS: objetivo ${JSON.stringify(entry)}`);
            }
            return {
              id: int(pair[0], "QS.objective"),
              done: bit(pair[1], "QS.objectiveDone"),
            };
          }),
    previousStep: optionalInt(parts[3], "QS.previousStep"),
    nextStep: optionalInt(parts[4], "QS.nextStep"),
    dialogId: optionalInt(dialog.slice(0, semi), "QS.dialogId"),
    dialogParams: dialog.slice(semi + 1),
  };
}

/** Entradas de la familia. */
export const QUEST_ENTRIES: readonly FamilyEntry<QuestPacket>[] = [
  {
    prefix: "QL",
    kind: "quest.list",
    source: "common/SocketManager.java:2900-2905",
    parse: parseQuestList,
  },
  {
    prefix: "QS",
    kind: "quest.detail",
    source: "common/SocketManager.java:2907-2915; quest/Quest.java:139-178",
    parse: parseQuestDetail,
  },
];

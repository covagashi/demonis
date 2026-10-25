/**
 * Vista de una misión para el diario (sprint 29 T2): nombre (`Q.q`), etapa actual (`Q.s`) con sus
 * recompensas y objetivos con su texto (`Q.o` + `objectiveText`). Todo sale del lang cargado; lo
 * que falta se rellena con un nombre genérico, nunca lanza.
 *
 * `Q.s[etapa].r` = `[xp, kamas, [[objeto, cantidad], …], …]` (índices 3 a 5 sin uso conocido).
 */

import { langSlot } from "../lang/slot";
import type { LangData } from "../lang/types";
import type { QuestDetail, QuestsState } from "../state/quests";
import { objectiveText, type QuestObjectiveDef } from "./objectiveText";

export interface QuestRewardItem {
  id: number;
  quantity: number;
  name: string;
}

export interface QuestStepView {
  name: string;
  description: string;
  rewards: { xp: number; kamas: number; items: QuestRewardItem[] };
}

export interface QuestObjectiveView {
  text: string;
  done: boolean;
  /** Coordenadas del mapa del objetivo (`Q.o[id].x/y`), si las trae. */
  position?: { x: number; y: number };
}

export interface QuestView {
  id: number;
  name: string;
  step: QuestStepView;
  objectives: QuestObjectiveView[];
  /** Nombre de la etapa anterior o siguiente; `null` si no la hay, `""` si no tiene nombre. */
  previousName: string | null;
  nextName: string | null;
}

/** El lang trae el literal `null` en las etapas sin nombre. */
function text(value: unknown): string {
  return typeof value === "string" && value !== "null" ? value : "";
}

const num = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;

/** Nombre de la misión (`Q.q`) o «Misión <id>». */
export function questName(id: number, lang: LangData): string {
  const n = langSlot(lang, "quests", "Q", "q", String(id));
  return typeof n === "string" && n !== "" ? n : `Misión ${id}`;
}

function stepName(step: number | null, lang: LangData): string | null {
  if (step === null) return null;
  return text(langSlot(lang, "quests", "Q", "s", String(step), "n"));
}

function rewardItems(raw: unknown, lang: LangData): QuestRewardItem[] {
  if (!Array.isArray(raw)) return [];
  const items: QuestRewardItem[] = [];
  for (const entry of raw) {
    if (!Array.isArray(entry)) continue;
    const id = num(entry[0]);
    const quantity = num(entry[1]);
    if (id <= 0) continue;
    const n = langSlot(lang, "items", "I", "u", String(id), "n");
    items.push({
      id,
      quantity: quantity > 0 ? quantity : 1,
      name: typeof n === "string" && n !== "" ? n : `Objeto ${id}`,
    });
  }
  return items;
}

function stepView(step: number | null, lang: LangData): QuestStepView {
  const key = step === null ? null : String(step);
  const r = key === null ? null : langSlot(lang, "quests", "Q", "s", key, "r");
  const rewards = Array.isArray(r) ? r : [];
  return {
    name:
      key === null ? "" : text(langSlot(lang, "quests", "Q", "s", key, "n")),
    description:
      key === null ? "" : text(langSlot(lang, "quests", "Q", "s", key, "d")),
    rewards: {
      xp: num(rewards[0]),
      kamas: num(rewards[1]),
      items: rewardItems(rewards[2], lang),
    },
  };
}

function objectiveView(
  id: number,
  done: boolean,
  lang: LangData,
): QuestObjectiveView {
  const def = langSlot(lang, "quests", "Q", "o", String(id));
  if (typeof def !== "object" || def === null) {
    return { text: `Objetivo ${id}`, done };
  }
  const o = def as { t?: unknown; p?: unknown; x?: unknown; y?: unknown };
  const objective: QuestObjectiveDef = {
    t: typeof o.t === "number" ? o.t : 0,
    p: Array.isArray(o.p)
      ? (o.p as unknown[]).filter(
          (v): v is string | number =>
            typeof v === "string" || typeof v === "number",
        )
      : [],
  };
  const view: QuestObjectiveView = {
    text: objectiveText(objective, lang),
    done,
  };
  if (typeof o.x === "number" && typeof o.y === "number") {
    view.position = { x: o.x, y: o.y };
  }
  return view;
}

/** Vista de una misión a partir de su último `QS`. */
export function questView(detail: QuestDetail, lang: LangData): QuestView {
  return {
    id: detail.id,
    name: questName(detail.id, lang),
    step: stepView(detail.currentStep, lang),
    objectives: detail.objectives.map((o) => objectiveView(o.id, o.done, lang)),
    previousName: stepName(detail.previousStep, lang),
    nextName: stepName(detail.nextStep, lang),
  };
}

export interface QuestListItem {
  id: number;
  name: string;
  done: boolean;
  /** Es la misión abierta en el diario. */
  open: boolean;
  /** Nombre de la etapa actual si ya llegó su `QS`; `null` si no. */
  stepName: string | null;
  /** Objetivos hechos y totales de la etapa actual si ya llegó su `QS`; `null` si no. */
  progress: { done: number; total: number } | null;
}

/** Lo que pinta el diario (T4): lista con nombres y la misión abierta. */
export interface QuestJournalView {
  /** El diario está abierto (`questsOpen`). */
  open: boolean;
  /** `QL` aún no ha llegado. */
  loading: boolean;
  /** Hay un cambio sin refrescar (`stale`). */
  stale: boolean;
  /** Misiones en curso primero, terminadas después; dentro de cada grupo por nombre. */
  items: QuestListItem[];
  /** Vista de `openId`; `null` si no hay misión abierta o su `QS` no ha llegado. */
  selected: QuestView | null;
}

/** Selector del diario para la UI. */
export function selectQuestJournal(
  quests: QuestsState,
  lang: LangData,
): QuestJournalView {
  const items = (quests.list ?? [])
    .map((q): QuestListItem => {
      const detail = quests.details.get(q.id);
      const step =
        detail === undefined ? null : stepName(detail.currentStep, lang);
      return {
        id: q.id,
        name: questName(q.id, lang),
        done: q.done,
        open: q.id === quests.openId,
        stepName: step === null || step === "" ? null : step,
        progress:
          detail === undefined
            ? null
            : {
                done: detail.objectives.filter((o) => o.done).length,
                total: detail.objectives.length,
              },
      };
    })
    .sort(
      (a, b) =>
        Number(a.done) - Number(b.done) || a.name.localeCompare(b.name, "es"),
    );
  const detail =
    quests.openId === null ? undefined : quests.details.get(quests.openId);
  return {
    open: quests.open,
    loading: quests.list === null,
    stale: quests.stale,
    items,
    selected: detail === undefined ? null : questView(detail, lang),
  };
}

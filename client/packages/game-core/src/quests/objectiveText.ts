/**
 * Texto de un objetivo del diario (`lang.quests.Q.o[id]`, sprint 29 T2). En el Java el «objetivo»
 * del lang es el «step» del servidor (`Q.o`) y la «etapa» es `Q.s`: no se cruzan.
 *
 * La plantilla sale de `Q.t[tipo]` y se rellena con `formatEffect` (sprint 21). La resolución de
 * cada parámetro `p[n]` (`#n+1`) depende del tipo; la de los tipos 5, 10, 11 y 13 es INFERIDA
 * (sin muestra): un parámetro que no resuelve se muestra tal cual.
 */

import { formatEffect } from "../items/effectText";
import { langSlot } from "../lang/slot";
import type { LangData } from "../lang/types";

/** Objetivo de `Q.o`: tipo y parámetros (más `x`/`y`, que usa `questView`). */
export interface QuestObjectiveDef {
  t: number;
  p: readonly (string | number)[];
}

type ParamKind = "raw" | "npc" | "item" | "monster" | "subarea";

/** Resolución por tipo, en el orden de `p` (`#1`, `#2`, `#3`). Lo no listado va tal cual. */
const PARAM_KINDS: Readonly<Record<number, readonly ParamKind[]>> = {
  0: ["raw"],
  1: ["npc"],
  2: ["npc", "item", "raw"],
  3: ["npc", "item", "raw"],
  4: ["raw"],
  5: ["subarea"],
  6: ["monster", "raw"],
  7: ["monster"],
  8: ["item"],
  9: ["npc"],
  10: ["npc", "raw"],
  11: ["raw"],
  12: ["npc", "monster", "raw"],
  13: ["monster"],
};

const name = (value: unknown): string | null =>
  typeof value === "string" && value !== "" ? value : null;

function lookup(
  kind: ParamKind,
  id: string | number,
  lang: LangData,
): string | null {
  // Solo los parámetros numéricos (o texto con un entero) pueden ser un id.
  const key = typeof id === "number" ? String(id) : id;
  if (!/^\d+$/.test(key)) return null;
  switch (kind) {
    case "npc":
      return name(langSlot(lang, "npc", "N", "d", key, "n"));
    case "item":
      return name(langSlot(lang, "items", "I", "u", key, "n"));
    case "monster":
      return name(langSlot(lang, "monsters", "M", key, "n"));
    case "subarea":
      return name(langSlot(lang, "maps", "MA", "sa", key, "n"));
    default:
      return null;
  }
}

/** Texto de un objetivo con sus parámetros resueltos desde el lang cargado. */
export function objectiveText(
  objective: QuestObjectiveDef,
  lang: LangData,
): string {
  const kinds = PARAM_KINDS[objective.t] ?? [];
  const params = objective.p.map((raw, i) => {
    const kind = kinds[i] ?? "raw";
    const resolved = kind === "raw" ? null : lookup(kind, raw, lang);
    return resolved ?? String(raw);
  });
  const template = langSlot(lang, "quests", "Q", "t", String(objective.t));
  if (typeof template !== "string" || template === "") {
    return params.join(" ");
  }
  return formatEffect(template, params).trim();
}

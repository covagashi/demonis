import { normalizeName } from "../exchange/batch";
import { langSlot } from "../lang/slot";
import type { LangData } from "../lang/types";
import type { HdvModel } from "./models";

/**
 * Grupos de efectos de los filtros del HDV (sprint 25, T4). Ids VERIFICADOS en
 * `fight/spells/EffectConstant.java` y `kernel/Constant.java:497`; los textos de cada efecto
 * salen de `lang.effects.E[id].d`. Las resistencias fijas 240 a 244 se rotulan con el lang
 * (`es`/`fr`: 240 tierra, 241 agua, 242 aire, 243 fuego, 244 neutra, el mismo orden que las %).
 * El Java del servidor las trata en otro orden (240 fuego, 241 neutra, 242 tierra, 243 agua,
 * 244 aire; `EffectConstant.java:131-135`): ver `docs/server-issues.md`.
 */

export type HdvGroupId =
  | "main"
  | "secondary"
  | "damage"
  | "resistance"
  | "sets";

export interface HdvGroup {
  readonly id: HdvGroupId;
  /** Efectos del grupo, en el orden de la UI. Vacío en «Panoplias» (ver `setsForTemplates`). */
  readonly effectIds: readonly number[];
}

const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

export const HDV_GROUPS: readonly HdvGroup[] = [
  {
    id: "main",
    // Vitalidad, Sabiduría, Fuerza, Inteligencia, Suerte, Agilidad, PA, PM, Alcance,
    // Invocaciones, Iniciativa, Prospección, Pods.
    effectIds: [
      125, 124, 118, 126, 123, 119, 111, 128, 117, 182, 174, 176, 158,
    ],
  },
  {
    id: "secondary",
    // Golpes críticos, Curas, Reenvío de daños, Daños de trampa, % daños de trampa,
    // Esquiva PA, Esquiva PM.
    effectIds: [115, 178, 220, 225, 226, 160, 161],
  },
  {
    id: "damage",
    // Daños, % daños, Daños físicos, Dominio de arma y daños y robos de arma 91 a 100.
    effectIds: [112, 138, 142, 165, ...range(91, 100)],
  },
  {
    id: "resistance",
    effectIds: [
      ...range(210, 214), // % tierra, agua, aire, fuego, neutra
      ...range(240, 244), // fijas; etiqueta del lang: tierra, agua, aire, fuego, neutra
      ...range(250, 254), // PvP %, mismo orden que las %
      ...range(260, 264), // PvP fijas, mismo orden que las %
    ],
  },
  { id: "sets", effectIds: [] },
];

/** El grupo de efectos al que pertenece un efecto, o `null`. */
export function groupOfEffect(effectId: number): HdvGroupId | null {
  for (const group of HDV_GROUPS) {
    if (group.effectIds.includes(effectId)) return group.id;
  }
  return null;
}

export interface HdvSetOption {
  readonly id: number;
  readonly name: string;
}

/**
 * Panoplias (`lang.itemsets.IS`) con al menos un modelo entre `models` (los de la categoría
 * actual), por nombre sin tildes y después por id.
 */
export function setsForTemplates(
  lang: LangData,
  models: readonly HdvModel[],
): HdvSetOption[] {
  const ids = new Set<number>();
  for (const model of models) {
    if (model.setId !== null) ids.add(model.setId);
  }
  const options: HdvSetOption[] = [];
  for (const id of ids) {
    const name = langSlot(lang, "itemsets", "IS", String(id), "n");
    if (typeof name === "string") options.push({ id, name: name.trim() });
  }
  return options.sort((a, b) =>
    normalizeName(a.name) < normalizeName(b.name)
      ? -1
      : normalizeName(a.name) > normalizeName(b.name)
        ? 1
        : a.id - b.id,
  );
}

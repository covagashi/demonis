/** Consultas al lang `items` e `itemsets` del panel Inventario (sprint 21, T6). */

import { itemTemplateOf, itemTypeOf, type LangData } from "@dc/game-core";

type Rec = Readonly<Record<string, unknown>>;

function rec(value: unknown): Rec | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Rec)
    : undefined;
}

export function itemName(lang: LangData, templateId: number): string {
  const n = itemTemplateOf(lang, templateId)?.n;
  return typeof n === "string" ? n : `#${templateId}`;
}

export function itemTypeName(lang: LangData, templateId: number): string {
  const type = itemTypeOf(lang, templateId);
  if (type === null) return "";
  const n = rec(rec(rec(lang.items)?.I)?.t)?.[String(type)];
  const name = rec(n)?.n;
  return typeof name === "string" ? name : "";
}

/** Pods de una unidad (`I.u[id].w`). */
export function itemPods(lang: LangData, templateId: number): number {
  const w = itemTemplateOf(lang, templateId)?.w;
  return typeof w === "number" ? w : 0;
}

export function itemDescription(lang: LangData, templateId: number): string {
  const d = itemTemplateOf(lang, templateId)?.d;
  return typeof d === "string" ? d : "";
}

/** Gfx del icono (`I.u[id].g`). */
export function itemGfx(lang: LangData, templateId: number): number | null {
  const g = itemTemplateOf(lang, templateId)?.g;
  return typeof g === "number" ? g : null;
}

export interface ItemSetInfo {
  id: number;
  name: string;
  templates: readonly number[];
}

const setIndex = new WeakMap<LangData, Map<number, ItemSetInfo>>();

/** Panoplia a la que pertenece la plantilla (`itemsets.IS[id] = { i: plantillas, n: nombre }`). */
export function itemSetOf(
  lang: LangData,
  templateId: number,
): ItemSetInfo | null {
  let index = setIndex.get(lang);
  if (index === undefined) {
    index = new Map();
    const sets = rec(rec(lang.itemsets)?.IS);
    for (const [key, value] of Object.entries(sets ?? {})) {
      const entry = rec(value);
      const items = entry?.i;
      if (!Array.isArray(items)) continue;
      const info: ItemSetInfo = {
        id: Number(key),
        name: typeof entry?.n === "string" ? entry.n.trim() : key,
        templates: items.filter((x): x is number => typeof x === "number"),
      };
      for (const template of info.templates) index.set(template, info);
    }
    setIndex.set(lang, index);
  }
  return index.get(templateId) ?? null;
}

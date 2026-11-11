/**
 * Selectores del inventario (sprint 21 T3). Puros: leen `state.inventory` y, para categorías,
 * nombres y niveles, el lang `items` (`I.u`, `I.t`).
 */

import { compareByRarity } from "../items/rarity";
import { EMPTY_LANG, type LangData } from "../lang/types";
import {
  itemLevelOf,
  itemSuperTypeOf,
  itemTemplateOf,
} from "../rules/equipment";
import type { ItemInstance, SessionState } from "../state/types";

/** Objetos equipados por posición (0 a 27...); la mochila (`-1`) no entra. */
export function selectEquipped(
  state: SessionState,
): ReadonlyMap<number, ItemInstance> {
  const equipped = new Map<number, ItemInstance>();
  for (const item of state.inventory.items.values()) {
    if (item.position >= 0) equipped.set(item.position, item);
  }
  return equipped;
}

/** Posiciones de la barra de bonificaciones (`Buff.as:5-7`): 20 a 27 y 66 a 74 (tónicos). */
const BUFF_POSITIONS_FIRST = 20;
const BUFF_POSITIONS_LAST = 27;
const BUFF_TONIC_FIRST = 66;
const BUFF_TONIC_LAST = 74;

/** `true` si `position` es de la barra de bonificaciones. */
function isBuffPosition(position: number): boolean {
  return (
    (position >= BUFF_POSITIONS_FIRST && position <= BUFF_POSITIONS_LAST) ||
    (position >= BUFF_TONIC_FIRST && position <= BUFF_TONIC_LAST)
  );
}

/**
 * Objetos de bonificación activos (sprint 53, H76; `Buff.as:45-103`): mutación, rol, maldición,
 * bendición, PNJ seguidor y caramelo (posiciones 20 a 27, `kernel/Constant.java:75-80`) y tónicos
 * (66 a 74, `Constant.java:82-91`), por posición. Ni el equipo (0 a 15) ni la mochila entran.
 */
export function selectBuffItems(state: SessionState): ItemInstance[] {
  return [...state.inventory.items.values()]
    .filter((item) => isBuffPosition(item.position))
    .sort((a, b) => a.position - b.position || a.guid - b.guid);
}

export type BagSortKey = "name" | "level" | "quantity" | "rarity";

export interface BagSort {
  key: BagSortKey;
  dir: "asc" | "desc";
}

export interface BagFilter {
  /** Supertipo de `lang.items.I.t` (1 amuleto, 2 arma, ...). Sin él, todas. */
  category?: number;
  sort?: BagSort;
}

function nameOf(lang: LangData, item: ItemInstance): string {
  const n = itemTemplateOf(lang, item.templateId)?.n;
  return typeof n === "string" ? n : "";
}

function compare(
  lang: LangData,
  key: BagSortKey,
  a: ItemInstance,
  b: ItemInstance,
): number {
  switch (key) {
    case "name":
      return nameOf(lang, a).localeCompare(nameOf(lang, b), "es");
    case "level":
      return (
        (itemLevelOf(lang, a.templateId) ?? 0) -
        (itemLevelOf(lang, b.templateId) ?? 0)
      );
    case "quantity":
      return a.quantity - b.quantity;
    case "rarity":
      return compareByRarity(b.rarity, a.rarity);
  }
}

/**
 * Objetos de la mochila (`position === -1`), filtrados por categoría y ordenados. Sin `sort`
 * queda el orden de llegada; el orden es estable y desempata por guid.
 */
export function selectBag(
  state: SessionState,
  filter: BagFilter = {},
  lang: LangData = EMPTY_LANG,
): ItemInstance[] {
  let bag = [...state.inventory.items.values()].filter(
    (item) => item.position === -1,
  );
  const { category, sort } = filter;
  if (category !== undefined) {
    bag = bag.filter(
      (item) => itemSuperTypeOf(lang, item.templateId) === category,
    );
  }
  if (sort !== undefined) {
    const sign = sort.dir === "asc" ? 1 : -1;
    bag.sort((a, b) => sign * compare(lang, sort.key, a, b) || a.guid - b.guid);
  }
  return bag;
}

import type { ItemEffect, ItemInstance } from "@dc/protocol";

import type { LangData } from "../lang/types";
import { itemTypeOf } from "../rules/equipment";

/**
 * Pasos de XP por nivel de un objeto vivo (`datacenter/Item.as:68`, `LEVEL_STEP`). El nivel `n`
 * empieza en `LEVEL_STEP[n - 1]` y termina en `LEVEL_STEP[n]`.
 */
export const LIVING_LEVEL_STEP: readonly number[] = [
  0, 10, 21, 33, 46, 60, 75, 91, 108, 126, 145, 165, 186, 208, 231, 255, 280,
  306, 333, 361,
];

/** Estado del objeto vivo: 0 delgaducho, 1 colmado, 2 obeso (`LivingItemsViewer.as:47`). */
export type LivingMood = 0 | 1 | 2;

export interface LivingItemInfo {
  mood: LivingMood;
  /** Apariencia elegida, de 1 a `maxLevel` (efecto 972, `Item.as:922`). */
  skin: number;
  /** Nivel actual (`maxSkin`, `Item.as:652-664`). */
  level: number;
  /** Número de apariencias del objeto (efecto 975; sin él, 20, `Item.as:958-961`). */
  maxLevel: number;
  xp: number;
  xpMin: number;
  /** `null` en el último nivel (el Flash devuelve -1). */
  xpMax: number | null;
}

function p3Of(effects: readonly ItemEffect[], id: number): number | undefined {
  const e = effects.find((x) => x.id === id);
  if (e === undefined) return undefined;
  return typeof e.p3 === "number" ? e.p3 : 0;
}

/**
 * Estado, nivel y XP de un objeto vivo a partir de sus efectos 971 a 975
 * (`object/GameObject.java:1155-1167`; lectura en `datacenter/Item.as:900-935`). `null` si el
 * objeto no lleva el efecto 970.
 */
export function livingItemInfo(item: {
  effects: readonly ItemEffect[];
}): LivingItemInfo | null {
  const { effects } = item;
  if (!effects.some((e) => e.id === 970)) return null;
  const moodRaw = p3Of(effects, 971) ?? 0;
  const mood: LivingMood = moodRaw === 1 ? 1 : moodRaw === 0 ? 0 : 2;
  const xp = p3Of(effects, 974) ?? 0;
  const maxLevel = p3Of(effects, 975) ?? LIVING_LEVEL_STEP.length;
  let level = maxLevel;
  let xpMin = 0;
  let xpMax: number | null = null;
  for (let i = 1; i < maxLevel; i++) {
    const step = LIVING_LEVEL_STEP[i];
    if (step === undefined) break;
    if (xp < step) {
      level = i;
      xpMin = LIVING_LEVEL_STEP[i - 1] ?? 0;
      xpMax = step;
      break;
    }
  }
  if (xpMax === null) xpMin = LIVING_LEVEL_STEP[maxLevel - 1] ?? 0;
  const skinRaw = p3Of(effects, 972);
  const skin = skinRaw === undefined || skinRaw < 1 ? 1 : skinRaw;
  return { mood, skin, level, maxLevel, xp, xpMin, xpMax };
}

/** Efecto 983: objeto ligado a la cuenta, no intercambiable (`Item.as:58`, `OBJECT_ACTION_LINK_ACCOUNT`). */
const LINK_ACCOUNT_EFFECT = 983;

/** Tipo efectivo: el real del efecto 973 si lo hay, si no el de la plantilla (`Item.as:293-300`). */
function effectiveType(lang: LangData, item: ItemInstance): number | null {
  const real = p3Of(item.effects, 973);
  return real !== undefined && real !== 0
    ? real
    : itemTypeOf(lang, item.templateId);
}

/**
 * Objetos con los que se puede alimentar un objeto vivo (`gapi/ui/ChooseFeed.as:62-80`, abierto
 * con `itemsType: [type]`): mismo tipo, sin apariencia (no vivos), en la bolsa e intercambiables.
 */
export function feedCandidates(
  lang: LangData,
  items: Iterable<ItemInstance>,
  living: ItemInstance,
): ItemInstance[] {
  const type = effectiveType(lang, living);
  return [...items].filter(
    (i) =>
      i.guid !== living.guid &&
      i.position === -1 &&
      !i.effects.some((e) => e.id === 972 || e.id === LINK_ACCOUNT_EFFECT) &&
      effectiveType(lang, i) === type,
  );
}

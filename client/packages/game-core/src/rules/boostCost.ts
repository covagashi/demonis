/**
 * Coste del boost de características (sprint 21 T4). Fuentes en `02-game/src`:
 * `client/Player.java:boostStats2` y `client/Classe.java:getBoostStat`. El servidor calcula el
 * tramo con el valor actual de la característica antes de cada punto; esta vista previa lo repite.
 */

import type { LangData } from "../lang/types";

/** `[umbral, coste]` o `[umbral, coste, ganancia]` (`lang.classes.G[clase].b10..b15`). */
export type BoostTier =
  | readonly [number, number]
  | readonly [number, number, number];

export interface BoostPreview {
  capitalSpent: number;
  pointsGained: number;
}

/** Ids de `AB` que reparten capital: 10 fuerza, 11 vitalidad, 12 sabiduría, 13 suerte, 14 agilidad, 15 inteligencia. */
export const BOOST_STAT_IDS = [10, 11, 12, 13, 14, 15] as const;

/** Id de `AB` -> id de efecto en `As` (`Player.java:boostStats2`). */
export const BOOST_EFFECT_OF_STAT: Readonly<Record<number, number>> = {
  10: 118,
  11: 125,
  12: 124,
  13: 123,
  14: 119,
  15: 126,
};

/** Tramo por defecto del servidor cuando ninguno aplica. */
const DEFAULT_TIER: BoostTier = [0, 1, 1];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Tramos de la clase para el stat `statId` (10 a 15), de `lang.classes.G[clase].b<statId>`.
 * `null` si la clase no está en el lang (las modernas 21 a 27) o el id no es de capital: sin
 * vista previa.
 */
export function boostTiersOf(
  lang: LangData,
  classId: number,
  statId: number,
): readonly BoostTier[] | null {
  if (!(BOOST_STAT_IDS as readonly number[]).includes(statId)) return null;
  const classes = isRecord(lang.classes) ? lang.classes : undefined;
  const group = isRecord(classes?.G) ? classes.G : undefined;
  const entry = group?.[String(classId)];
  if (!isRecord(entry)) return null;
  const raw = entry[`b${statId}`];
  if (!Array.isArray(raw)) return null;
  const tiers: BoostTier[] = [];
  for (const t of raw) {
    if (!Array.isArray(t) || t.length < 2) return null;
    const [threshold, cost, gain] = t as unknown[];
    if (typeof threshold !== "number" || typeof cost !== "number") return null;
    tiers.push(
      typeof gain === "number" ? [threshold, cost, gain] : [threshold, cost],
    );
  }
  return tiers;
}

/** Tramo aplicable: el de mayor umbral `<= valor` (`Classe.getBoostStat`). */
export function tierFor(tiers: readonly BoostTier[], value: number): BoostTier {
  let best: BoostTier | null = null;
  for (const tier of tiers) {
    if (tier[0] <= value && (best === null || tier[0] >= best[0])) best = tier;
  }
  return best ?? DEFAULT_TIER;
}

/**
 * Capital que cuesta repartir `points` puntos de característica desde `statBase`, recalculando el
 * tramo antes de cada paso. Como el servidor, se detiene al faltar capital para el siguiente paso
 * (`capital` por defecto infinito) y una ganancia mayor que 1 puede pasarse de `points`.
 */
export function previewBoost(
  tiers: readonly BoostTier[],
  statBase: number,
  points: number,
  capital = Number.POSITIVE_INFINITY,
): BoostPreview {
  let value = statBase;
  let left = capital;
  let capitalSpent = 0;
  let pointsGained = 0;
  while (pointsGained < points) {
    const [, cost, gain = 1] = tierFor(tiers, value);
    if (left < cost) break;
    left -= cost;
    capitalSpent += cost;
    pointsGained += gain;
    value += gain;
  }
  return { capitalSpent, pointsGained };
}

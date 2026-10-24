import type { LangData } from "../../src/lang/types";
import realFixture from "./fixtures/lang-real.json";

/** `<idHex>#<minHex>#<maxHex>#0#0d0+0`: un efecto de `statsTemplate`. */
export function fx(effectId: number, min: number, max = 0): string {
  return `${effectId.toString(16)}#${min.toString(16)}#${max.toString(16)}#0#0d0+0`;
}

export interface SyntheticModel {
  id: number;
  name: string;
  level: number;
  type?: number;
  set?: number;
  conditions?: string;
  stats?: readonly string[];
}

/** Lang mínimo (`items.I.u`, `itemstats.ISTA`, `itemsets.IS`) con los modelos dados. */
export function makeLang(
  models: readonly SyntheticModel[],
  sets: Record<number, string> = {},
): LangData {
  const u: Record<string, Record<string, unknown>> = {};
  const ista: Record<string, string> = {};
  for (const m of models) {
    u[String(m.id)] = {
      n: m.name,
      l: m.level,
      t: m.type ?? 1,
      ...(m.set !== undefined ? { s: m.set } : {}),
      ...(m.conditions !== undefined ? { c: m.conditions } : {}),
    };
    if (m.stats !== undefined) ista[String(m.id)] = m.stats.join(",");
  }
  const is: Record<string, { i: number[]; n: string }> = {};
  for (const [id, name] of Object.entries(sets)) is[id] = { i: [], n: name };
  return {
    items: { I: { u } },
    itemstats: { ISTA: ista },
    itemsets: { IS: is },
  };
}

/** Modelos reales del lang `es` (subconjunto copiado a `fixtures/lang-real.json`). */
export const REAL_LANG: LangData = realFixture as unknown as LangData;

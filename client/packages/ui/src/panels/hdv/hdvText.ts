/**
 * Textos del mercadillo que salen del lang (sprint 25, T6): nombres de categoría (`items.I.t`),
 * nombre corto de un efecto para los filtros (`effects.E[id].d` sin el valor), efectos de una
 * panoplia (`YIS`), condiciones del modelo (`I.u[id].c`) y nombre de un monstruo (almas).
 * Solo presentación: la regla de filtrado y la vista salen de `@dc/game-core`.
 */

import { type EffectParam, formatEffect, type LangData } from "@dc/game-core";

import { t } from "../../i18n";

type Rec = Readonly<Record<string, unknown>>;

function rec(value: unknown): Rec | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Rec)
    : undefined;
}

/** Nombre de una categoría del HDV (`items.I.t[tipo].n`); `#tipo` si el lang no la tiene. */
export function categoryName(lang: LangData, type: number): string {
  const name = rec(rec(rec(rec(lang.items)?.I)?.t)?.[String(type)])?.n;
  return typeof name === "string" && name.trim() !== ""
    ? name.trim()
    : `#${type}`;
}

/** Patrón `effects.E[id].d` del lang (`#1`, `{~1~2 a }`…), o `null`. */
export function effectPattern(lang: LangData, effectId: number): string | null {
  const d = rec(rec(rec(lang.effects)?.E)?.[String(effectId)])?.d;
  return typeof d === "string" ? d : null;
}

/**
 * Nombre corto de un efecto para «Añadir un efecto» y las filas de criterio. Sale del patrón del
 * lang sin el valor (`+#1{~1~2 a }#2 a la fuerza` → «Fuerza»). Unos pocos patrones no dejan un
 * nombre legible sin el valor («Permite cargar #1 pods más»): esos tienen clave
 * `panels.hdv.effect.<id>` en `es.json`, que manda.
 */
export function effectLabel(lang: LangData, effectId: number): string {
  const key = `panels.hdv.effect.${effectId}`;
  const override = t(key);
  if (override !== key) return override;
  const pattern = effectPattern(lang, effectId);
  if (pattern === null) return `#${effectId}`;
  const text = formatEffect(pattern, [])
    .replace(/\(\s*\)/g, "")
    .replace(/:\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[+-]\s*/, "")
    .replace(/^(a la|al|a los|a las|en|de)\s+/i, "")
    .trim();
  if (text === "") return `#${effectId}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Efecto de una panoplia (`YIS`: solo `p1`, siempre positivo) con el patrón del lang. */
export function setEffectText(
  lang: LangData,
  effect: { id: number; p1?: number | null },
): string | null {
  const pattern = effectPattern(lang, effect.id);
  if (pattern === null) return null;
  const params: EffectParam[] = [effect.p1 ?? undefined];
  return formatEffect(pattern, params);
}

/** Nombre de una panoplia (`itemsets.IS[id].n`) y sus piezas (`i`). */
export function itemSetInfo(
  lang: LangData,
  setId: number,
): { name: string; pieces: readonly number[] } | null {
  const entry = rec(rec(rec(lang.itemsets)?.IS)?.[String(setId)]);
  if (entry === undefined) return null;
  const pieces = Array.isArray(entry.i)
    ? entry.i.filter((x): x is number => typeof x === "number")
    : [];
  const name = typeof entry.n === "string" ? entry.n.trim() : `#${setId}`;
  return { name, pieces };
}

/** Nombre de un monstruo (`monsters.M[id].n`; categorías de almas). */
export function monsterName(lang: LangData, id: number): string {
  const n = rec(rec(rec(lang.monsters)?.M)?.[String(id)])?.n;
  return typeof n === "string" && n.trim() !== "" ? n.trim() : `#${id}`;
}

const CONDITION = /^([A-Za-z]{2})([<>=!~])(.+)$/;

/**
 * Condiciones del modelo (`I.u[id].c`, por ejemplo `CS>150&CV>400`) en frases cortas: una por
 * término `&`; las alternativas `|` se unen con «o». Los códigos sin clave
 * `panels.hdv.cond.<código>` se muestran tal cual.
 */
export function conditionLines(conditions: string): string[] {
  const out: string[] = [];
  for (const group of conditions.split("&")) {
    const parts = group
      .replace(/[()]/g, "")
      .split("|")
      .map((term) => term.trim())
      .filter((term) => term !== "")
      .map((term) => {
        const m = CONDITION.exec(term);
        if (m === null) return term;
        const [, code = "", op = "", value = ""] = m;
        const key = `panels.hdv.cond.${code}`;
        const label = t(key);
        if (label === key) return term;
        return t("panels.hdv.condition", { label, op, value });
      });
    if (parts.length > 0) out.push(parts.join(t("panels.hdv.or")));
  }
  return out;
}

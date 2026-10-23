import { type ItemEffect, parseItemEffects } from "@dc/protocol";

import type { LangData } from "../lang/types";

/**
 * Texto de efectos de objeto. `formatEffect` replica `ank/utils/PatternDecoder.as` (AS2) con las
 * cinco reglas del sprint 21; `describeItemEffects` aplica la regla de ausencia y marca los
 * efectos por encima del máximo de la plantilla (`over`) o ausentes de ella (`exo`).
 */

export type EffectParam = number | string | undefined;

const isDigit = (c: string | undefined): boolean =>
  c !== undefined && c >= "0" && c <= "9";

/** Decodifica `src` desde `start` hasta `}` (sin consumirlo). `cut` indica que `~n` cortó el grupo. */
function decode(
  src: string,
  start: number,
  params: readonly EffectParam[],
  nested: boolean,
): { out: string; end: number; cut: boolean } {
  let out = "";
  let i = start;
  while (i < src.length) {
    const c = src[i] as string;
    if (c === "}" && nested) return { out, end: i, cut: false };
    if (c === "#" && isDigit(src[i + 1])) {
      const v = params[Number(src[i + 1]) - 1];
      if (v !== undefined) out += String(v);
      i += 2;
    } else if (c === "~" && isDigit(src[i + 1])) {
      if (params[Number(src[i + 1]) - 1] === undefined) {
        // Parámetro ausente: se corta el grupo; hay que saltar hasta su `}`.
        return { out, end: i, cut: true };
      }
      i += 2;
    } else if (c === "{") {
      const inner = decode(src, i + 1, params, true);
      out += inner.out;
      i = inner.end;
      if (inner.cut) {
        // Salta lo que queda del grupo cortado (con llaves anidadas).
        let depth = 0;
        while (i < src.length) {
          const d = src[i];
          if (d === "{") depth++;
          else if (d === "}") {
            if (depth === 0) break;
            depth--;
          }
          i++;
        }
      }
      i++; // la `}` de cierre
    } else if (c === "[" && isDigit(src[i + 1]) && src[i + 2] === "]") {
      const v = params[Number(src[i + 1])];
      out += `${v === undefined ? "" : String(v)} `;
      i += 3;
    } else {
      out += c;
      i++;
    }
  }
  return { out, end: i, cut: false };
}

/** Rellena una plantilla de `lang.effects.E[id].d`. `params` = [p1, p2, p3, dados]. */
export function formatEffect(
  template: string,
  params: readonly EffectParam[],
): string {
  return decode(template, 0, params, false).out;
}

export interface DescribedEffect {
  id: number;
  text: string;
  kind: "normal" | "over" | "exo";
}

/** Lo mínimo de un objeto para describir sus efectos. */
export interface EffectSource {
  templateId: number;
  effects: readonly ItemEffect[];
}

interface Slot {
  readonly [key: string]: unknown;
}

function slot(root: unknown, ...path: string[]): unknown {
  let cur = root;
  for (const k of path) {
    if (typeof cur !== "object" || cur === null) return undefined;
    cur = (cur as Slot)[k];
  }
  return cur;
}

/** Cero cuenta como ausente (efectos de plantilla; en instancias, p2 y p3). */
const nz = <T>(v: T | undefined): T | undefined =>
  (v as unknown) === 0 ? undefined : v;

function maxOf(e: ItemEffect): number {
  return Math.max(e.p1 ?? 0, e.p2 ?? 0);
}

/**
 * Efectos de un objeto como texto. `source` `instance` (por defecto): p2 y p3 a 0 son ausentes
 * y p1 se muestra siempre. `template`: se describen los efectos de `itemstats` y cualquier 0 es
 * ausente. Los efectos sin plantilla en `lang.effects` se omiten.
 */
export function describeItemEffects(
  item: EffectSource,
  lang: LangData,
  source: "instance" | "template" = "instance",
): DescribedEffect[] {
  const stats = slot(lang, "itemstats", "ISTA", String(item.templateId));
  const templateEffects =
    typeof stats === "string" && stats !== "" ? parseItemEffects(stats) : null;
  const effects =
    source === "template" ? (templateEffects ?? []) : item.effects;
  const out: DescribedEffect[] = [];
  for (const e of effects) {
    const pattern = slot(lang, "effects", "E", String(e.id), "d");
    if (typeof pattern !== "string") continue;
    const params: EffectParam[] =
      source === "template"
        ? [nz(e.p1), nz(e.p2), nz(e.p3), e.dice]
        : [e.p1, nz(e.p2), nz(e.p3), undefined];
    let kind: DescribedEffect["kind"] = "normal";
    if (source === "instance" && templateEffects) {
      const same = templateEffects.filter((t) => t.id === e.id);
      if (same.length === 0) kind = "exo";
      else if (
        typeof e.p1 === "number" &&
        maxOf(e) > Math.max(...same.map(maxOf))
      ) {
        kind = "over";
      }
    }
    out.push({
      id: e.id,
      text: formatEffect(pattern, params),
      kind,
    });
  }
  return out;
}

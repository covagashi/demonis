import { type ItemEffect, parseItemEffects } from "@dc/protocol";

import { normalizeName } from "../exchange/batch";
import { langSlot } from "../lang/slot";
import type { LangData } from "../lang/types";

/**
 * Índice de modelos del HDV (sprint 25, T3). Cada modelo lleva su referencia natural: el
 * `statsTemplate` (`lang.itemstats.ISTA[id]`, más lo que añada `itemstats-extra`), con el máximo
 * natural de cada efecto. El motor de filtros (`filters.ts`) trabaja solo sobre este índice.
 *
 * Campos del lang `es` (VERIFICADO el 24-oct-2026 en `assets-out/lang/es/items.json`, `I.u[id]`):
 * `n` nombre, `l` nivel, `t` tipo, `s` panoplia (ausente si no tiene) y `c` condiciones
 * (`item_template.conditions`, por ejemplo `CS>150&CV>400`; ausente si no tiene).
 */

/** Referencia de un efecto en la plantilla del modelo. */
export interface ModelRef {
  /** `p1` de la plantilla (mínimo de la tirada). */
  readonly min: number;
  /** `p2` de la plantilla (máximo de la tirada; 0 si no hay). */
  readonly max: number;
  /** Máximo natural: `max > 0 ? max : min` (`feature/rarity/ItemRarity.java:58-63`). */
  readonly natMax: number;
}

export interface HdvModel {
  readonly id: number;
  readonly name: string;
  /** Nombre sin mayúsculas ni tildes, para buscar y ordenar. */
  readonly nameKey: string;
  readonly type: number;
  readonly level: number;
  /** Panoplia (`lang.itemsets.IS`) o `null`. */
  readonly setId: number | null;
  /** Condiciones de equipamiento (`I.u[id].c`), `""` si no hay. */
  readonly conditions: string;
  /** Referencias por efecto. Si un efecto aparece varias veces, la de mayor máximo natural. */
  readonly refs: ReadonlyMap<number, ModelRef>;
}

export interface ModelIndex {
  /** Tipos del HDV (`ECK11`) que cubre el índice. */
  readonly types: readonly number[];
  /** Modelos de un tipo, por id creciente. Se construye la primera vez y queda en caché. */
  forType(type: number): readonly HdvModel[];
  /** Un modelo por id, de cualquier tipo del lang; `undefined` si el lang no lo conoce. */
  get(templateId: number): HdvModel | undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toRefs(stats: unknown): Map<number, ModelRef> {
  const refs = new Map<number, ModelRef>();
  if (typeof stats !== "string" || stats === "") return refs;
  let effects: ItemEffect[];
  try {
    effects = parseItemEffects(stats, "statsTemplate");
  } catch {
    return refs; // referencia mal formada: el modelo se queda sin efectos filtrables
  }
  for (const e of effects) {
    const min = e.p1 ?? 0;
    const max = e.p2 ?? 0;
    const natMax = max > 0 ? max : min;
    const prev = refs.get(e.id);
    if (prev === undefined || natMax > prev.natMax) {
      refs.set(e.id, { min, max, natMax });
    }
  }
  return refs;
}

/**
 * Índice de los modelos de `types`. No recorre nada hasta el primer `forType` o `get`; después
 * cada modelo se construye una sola vez. Dos índices del mismo lang dan la misma salida.
 */
export function buildModelIndex(
  lang: LangData,
  types: readonly number[],
): ModelIndex {
  const items = langSlot(lang, "items", "I", "u");
  const ista = langSlot(lang, "itemstats", "ISTA");
  const byId = new Map<number, HdvModel | null>();
  const byType = new Map<number, HdvModel[]>();
  let idsByType: Map<number, number[]> | null = null;

  function build(templateId: number): HdvModel | undefined {
    const cached = byId.get(templateId);
    if (cached !== undefined) return cached ?? undefined;
    const raw = isRecord(items) ? items[String(templateId)] : undefined;
    if (!isRecord(raw) || typeof raw.n !== "string") {
      byId.set(templateId, null);
      return undefined;
    }
    const name = raw.n;
    const model: HdvModel = {
      id: templateId,
      name,
      nameKey: normalizeName(name),
      type: typeof raw.t === "number" ? raw.t : -1,
      level: typeof raw.l === "number" ? raw.l : 1,
      setId: typeof raw.s === "number" ? raw.s : null,
      conditions: typeof raw.c === "string" ? raw.c : "",
      refs: toRefs(isRecord(ista) ? ista[String(templateId)] : undefined),
    };
    byId.set(templateId, model);
    return model;
  }

  function groupIds(): Map<number, number[]> {
    if (idsByType !== null) return idsByType;
    const wanted = new Set(types);
    const groups = new Map<number, number[]>();
    if (isRecord(items)) {
      for (const key of Object.keys(items)) {
        const raw = items[key];
        if (!isRecord(raw) || typeof raw.t !== "number") continue;
        if (!wanted.has(raw.t)) continue;
        const list = groups.get(raw.t) ?? [];
        list.push(Number(key));
        groups.set(raw.t, list);
      }
    }
    for (const list of groups.values()) list.sort((a, b) => a - b);
    idsByType = groups;
    return groups;
  }

  return {
    types,
    forType(type) {
      const cached = byType.get(type);
      if (cached !== undefined) return cached;
      const models: HdvModel[] = [];
      for (const id of groupIds().get(type) ?? []) {
        const model = build(id);
        if (model !== undefined) models.push(model);
      }
      byType.set(type, models);
      return models;
    },
    get: build,
  };
}

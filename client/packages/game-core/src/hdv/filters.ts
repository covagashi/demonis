import { normalizeName } from "../exchange/batch";
import type { HdvModel, ModelIndex } from "./models";

/**
 * Motor de filtros del HDV (sprint 25, T4). Trabaja solo con la referencia natural de cada
 * modelo (`HdvModel.refs`), nunca con las tiradas de las ofertas: un exótico de una oferta no
 * hace admisible al modelo. Reglas (`sprints/sprint-25-hdv-moderno.md`, «Filtros sobre
 * referencias naturales»):
 * - Un criterio `{ effectId, min, max? }` se cumple si el modelo tiene el efecto en su
 *   referencia, `natMax >= min` y, si hay `max`, `natMax <= max`. `min` vacío vale 1.
 * - Los criterios se combinan con Y.
 * - Nombre sin mayúsculas ni tildes (subcadena); nivel por defecto 1 a 200, ambos inclusive;
 *   panoplia = la del modelo.
 * - Orden por nivel creciente, después por nombre sin tildes y después por id.
 */

export const LEVEL_MIN = 1;
export const LEVEL_MAX = 200;
/** Efectos como mucho en una búsqueda. */
export const MAX_EFFECT_CRITERIA = 12;
/** Mínimo cuando el campo está vacío. */
export const DEFAULT_EFFECT_MIN = 1;

export interface EffectCriterion {
  readonly effectId: number;
  /** Vacío (`null` o ausente) = 1. */
  readonly min?: number | null | undefined;
  /** Vacío (`null` o ausente) = sin tope. */
  readonly max?: number | null | undefined;
}

export interface FilterCriteria {
  readonly text: string;
  /** Por defecto 1. */
  readonly levelMin?: number | undefined;
  /** Por defecto 200. */
  readonly levelMax?: number | undefined;
  readonly effects: readonly EffectCriterion[];
  /** Panoplia exigida; `null` o ausente = cualquiera. */
  readonly setId?: number | null | undefined;
}

export type CriteriaCheck =
  | { readonly ok: true }
  | { readonly ok: false; readonly field: string; readonly reason: string };

function matchesEffect(model: HdvModel, c: EffectCriterion): boolean {
  const ref = model.refs.get(c.effectId);
  if (ref === undefined) return false;
  if (ref.natMax < (c.min ?? DEFAULT_EFFECT_MIN)) return false;
  if (c.max !== undefined && c.max !== null && ref.natMax > c.max) return false;
  return true;
}

function compareModels(a: HdvModel, b: HdvModel): number {
  if (a.level !== b.level) return a.level - b.level;
  if (a.nameKey !== b.nameKey) return a.nameKey < b.nameKey ? -1 : 1;
  return a.id - b.id;
}

/**
 * Los modelos de `templates` (el `EHL` actual) que cumplen `criteria`, ordenados. Los ids que
 * el lang no conoce se omiten. No valida: usa `validateCriteria` antes.
 */
export function filterModels(
  index: ModelIndex,
  templates: readonly number[],
  criteria: FilterCriteria,
): HdvModel[] {
  const text = normalizeName(criteria.text.trim());
  const levelMin = criteria.levelMin ?? LEVEL_MIN;
  const levelMax = criteria.levelMax ?? LEVEL_MAX;
  const setId = criteria.setId ?? null;
  const out: HdvModel[] = [];
  for (const id of new Set(templates)) {
    const model = index.get(id);
    if (model === undefined) continue;
    if (text !== "" && !model.nameKey.includes(text)) continue;
    if (model.level < levelMin || model.level > levelMax) continue;
    if (setId !== null && model.setId !== setId) continue;
    if (!criteria.effects.every((c) => matchesEffect(model, c))) continue;
    out.push(model);
  }
  return out.sort(compareModels);
}

const isCount = (v: number): boolean => Number.isInteger(v) && v >= 0;

/**
 * Comprueba los criterios antes de filtrar. `field` es `levelMin`, `levelMax`, `effects` (la
 * lista) o `effects.<i>.<effectId|min|max>`; `reason` va en español para la UI.
 */
export function validateCriteria(criteria: FilterCriteria): CriteriaCheck {
  const { levelMin, levelMax } = criteria;
  if (
    levelMin !== undefined &&
    (!Number.isInteger(levelMin) ||
      levelMin < LEVEL_MIN ||
      levelMin > LEVEL_MAX)
  ) {
    return {
      ok: false,
      field: "levelMin",
      reason: `El nivel mínimo debe ser un entero entre ${LEVEL_MIN} y ${LEVEL_MAX}.`,
    };
  }
  if (
    levelMax !== undefined &&
    (!Number.isInteger(levelMax) ||
      levelMax < LEVEL_MIN ||
      levelMax > LEVEL_MAX)
  ) {
    return {
      ok: false,
      field: "levelMax",
      reason: `El nivel máximo debe ser un entero entre ${LEVEL_MIN} y ${LEVEL_MAX}.`,
    };
  }
  if (levelMin !== undefined && levelMax !== undefined && levelMax < levelMin) {
    return {
      ok: false,
      field: "levelMax",
      reason: "El nivel máximo no puede ser menor que el mínimo.",
    };
  }
  if (criteria.effects.length > MAX_EFFECT_CRITERIA) {
    return {
      ok: false,
      field: "effects",
      reason: `No se pueden añadir más de ${MAX_EFFECT_CRITERIA} efectos.`,
    };
  }
  const seen = new Set<number>();
  for (const [i, c] of criteria.effects.entries()) {
    if (seen.has(c.effectId)) {
      return {
        ok: false,
        field: `effects.${i}.effectId`,
        reason: "Este efecto ya está en la lista.",
      };
    }
    seen.add(c.effectId);
    const min = c.min ?? null;
    const max = c.max ?? null;
    if (min !== null && !isCount(min)) {
      return {
        ok: false,
        field: `effects.${i}.min`,
        reason: "El mínimo debe ser un número entero de 0 o más.",
      };
    }
    if (max !== null && !isCount(max)) {
      return {
        ok: false,
        field: `effects.${i}.max`,
        reason: "El máximo debe ser un número entero de 0 o más.",
      };
    }
    if (min !== null && max !== null && max < min) {
      return {
        ok: false,
        field: `effects.${i}.max`,
        reason: "El máximo no puede ser menor que el mínimo.",
      };
    }
  }
  return { ok: true };
}

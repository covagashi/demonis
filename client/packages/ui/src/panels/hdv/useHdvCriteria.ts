/**
 * Criterios de filtro de la ventana del HDV (sprint 25, T6). Estado local de la ventana: no se
 * manda nada al servidor al cambiarlos (`filterModels` trabaja sobre la última `EHL`). El borrador
 * se valida al momento con `validateCriteria`; lo que se aplica a la lista es el último borrador
 * válido, 250 ms después del último cambio (regla del sprint).
 */

import {
  type CriteriaCheck,
  type FilterCriteria,
  LEVEL_MAX,
  LEVEL_MIN,
  validateCriteria,
} from "@dc/game-core";
import { useEffect, useMemo, useRef, useState } from "react";

/** Espera tras escribir antes de recalcular la lista (sprint 25, «Filtros»). */
export const HDV_FILTER_DELAY_MS = 250;

export interface CriterionDraft {
  effectId: number;
  /** Vacío = 1 (`DEFAULT_EFFECT_MIN`). */
  min: number | null;
  max: number | null;
}

export interface CriteriaDraft {
  text: string;
  levelMin: number | null;
  levelMax: number | null;
  effects: readonly CriterionDraft[];
  setId: number | null;
}

export const EMPTY_DRAFT: CriteriaDraft = {
  text: "",
  levelMin: LEVEL_MIN,
  levelMax: LEVEL_MAX,
  effects: [],
  setId: null,
};

export function toCriteria(draft: CriteriaDraft): FilterCriteria {
  return {
    text: draft.text,
    levelMin: draft.levelMin ?? LEVEL_MIN,
    levelMax: draft.levelMax ?? LEVEL_MAX,
    effects: draft.effects.map((e) => ({
      effectId: e.effectId,
      min: e.min,
      max: e.max,
    })),
    setId: draft.setId,
  };
}

export interface HdvCriteria {
  draft: CriteriaDraft;
  setDraft: (update: (draft: CriteriaDraft) => CriteriaDraft) => void;
  /** Resultado de `validateCriteria` sobre el borrador. */
  check: CriteriaCheck;
  /** Criterios que se aplican a la lista (último borrador válido, con la espera). */
  applied: FilterCriteria;
  reset: () => void;
}

export function useHdvCriteria(
  initial: CriteriaDraft = EMPTY_DRAFT,
): HdvCriteria {
  const [draft, setDraftState] = useState<CriteriaDraft>(initial);
  const criteria = useMemo(() => toCriteria(draft), [draft]);
  const check = useMemo(() => validateCriteria(criteria), [criteria]);
  const [applied, setApplied] = useState<FilterCriteria>(() =>
    toCriteria(initial),
  );
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!check.ok) return;
    const timer = setTimeout(() => setApplied(criteria), HDV_FILTER_DELAY_MS);
    return () => clearTimeout(timer);
  }, [criteria, check]);

  return {
    draft,
    setDraft: (update) => setDraftState((prev) => update(prev)),
    check,
    applied,
    reset: () => setDraftState(EMPTY_DRAFT),
  };
}

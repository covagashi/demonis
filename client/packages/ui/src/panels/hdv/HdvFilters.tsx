/**
 * Secciones plegables de filtros del HDV (sprint 25, T6; maqueta v14 `25-mercadillo`): una por
 * grupo de `HDV_GROUPS` con «+ Añadir un efecto» y una fila mínimo / máximo por criterio; la de
 * panoplias elige una panoplia de las que tienen modelos en la categoría. El error de
 * `validateCriteria` se pinta bajo la fila que lo provoca.
 */

import {
  type CriteriaCheck,
  HDV_GROUPS,
  type HdvGroupId,
  type HdvSetOption,
  type LangData,
  MAX_EFFECT_CRITERIA,
} from "@dc/game-core";
import type { ReactElement } from "react";

import { Collapsible } from "../../components/Collapsible";
import { NumberInput } from "../../components/NumberInput";
import { t } from "../../i18n";
import styles from "./HdvWindow.module.css";
import { effectLabel } from "./hdvText";
import type { CriteriaDraft, CriterionDraft } from "./useHdvCriteria";

export interface HdvFiltersProps {
  lang: LangData;
  draft: CriteriaDraft;
  check: CriteriaCheck;
  /** Panoplias con modelos en la categoría (`setsForTemplates`). */
  sets: readonly HdvSetOption[];
  open: Readonly<Record<string, boolean>>;
  onOpenChange: (group: HdvGroupId, open: boolean) => void;
  onChange: (update: (draft: CriteriaDraft) => CriteriaDraft) => void;
}

const ERROR_FIELD = /^effects\.(\d+)\.(min|max|effectId)$/;

/** Índice del criterio al que apunta el error de `validateCriteria` (o `null`). */
function errorIndex(check: CriteriaCheck): number | null {
  if (check.ok) return null;
  const m = ERROR_FIELD.exec(check.field);
  return m === null ? null : Number(m[1]);
}

function CriterionRow({
  label,
  criterion,
  error,
  onChange,
  onRemove,
}: {
  label: string;
  criterion: CriterionDraft;
  error: string | null;
  onChange: (next: CriterionDraft) => void;
  onRemove: () => void;
}): ReactElement {
  return (
    <div className={styles.critBlock}>
      <div className={styles.crit} data-effect={criterion.effectId}>
        <span className={styles.critName}>{label}</span>
        <NumberInput
          className={styles.compact ?? ""}
          label={
            <span className={styles.srOnly}>
              {t("panels.hdv.minOf", { name: label })}
            </span>
          }
          value={criterion.min}
          min={0}
          onValueChange={(min) => onChange({ ...criterion, min })}
        />
        <NumberInput
          className={styles.compact ?? ""}
          label={
            <span className={styles.srOnly}>
              {t("panels.hdv.maxOf", { name: label })}
            </span>
          }
          value={criterion.max}
          min={0}
          onValueChange={(max) => onChange({ ...criterion, max })}
        />
        <button
          type="button"
          className={styles.critRemove}
          aria-label={t("panels.hdv.removeOf", { name: label })}
          onClick={onRemove}
        >
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d="M3 3 9 9M9 3 3 9" />
          </svg>
        </button>
      </div>
      {error !== null && (
        <p className={styles.critError} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function HdvFilters({
  lang,
  draft,
  check,
  sets,
  open,
  onOpenChange,
  onChange,
}: HdvFiltersProps): ReactElement {
  const failing = errorIndex(check);
  const full = draft.effects.length >= MAX_EFFECT_CRITERIA;
  return (
    <div className={styles.groups}>
      {HDV_GROUPS.map((group) => {
        const title = t(`panels.hdv.group.${group.id}`);
        if (group.id === "sets") {
          const chosen = sets.find((s) => s.id === draft.setId);
          const count = draft.setId === null ? 0 : 1;
          return (
            <Collapsible
              key={group.id}
              className={styles.section ?? ""}
              open={open[group.id] === true}
              onOpenChange={(next) => onOpenChange(group.id, next)}
              title={
                <>
                  {title}
                  {count > 0 && <small className={styles.badge}>{count}</small>}
                </>
              }
            >
              {draft.setId !== null && (
                <div className={styles.crit}>
                  <span className={styles.critName}>
                    {chosen?.name ?? `#${draft.setId}`}
                  </span>
                  <button
                    type="button"
                    className={styles.critRemove}
                    aria-label={t("panels.hdv.removeOf", {
                      name: chosen?.name ?? `#${draft.setId}`,
                    })}
                    onClick={() => onChange((d) => ({ ...d, setId: null }))}
                  >
                    <svg viewBox="0 0 12 12" aria-hidden="true">
                      <path d="M3 3 9 9M9 3 3 9" />
                    </svg>
                  </button>
                </div>
              )}
              <select
                className={styles.add}
                aria-label={t("panels.hdv.chooseSet")}
                value=""
                disabled={sets.length === 0}
                onChange={(event) => {
                  const id = Number(event.target.value);
                  if (event.target.value !== "" && Number.isFinite(id)) {
                    onChange((d) => ({ ...d, setId: id }));
                  }
                }}
              >
                <option value="">
                  {sets.length === 0
                    ? t("panels.hdv.noSets")
                    : t("panels.hdv.chooseSet")}
                </option>
                {sets.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Collapsible>
          );
        }
        const rows = draft.effects
          .map((criterion, index) => ({ criterion, index }))
          .filter(({ criterion }) =>
            group.effectIds.includes(criterion.effectId),
          );
        const available = group.effectIds.filter(
          (id) => !draft.effects.some((e) => e.effectId === id),
        );
        return (
          <Collapsible
            key={group.id}
            className={styles.section ?? ""}
            open={open[group.id] === true}
            onOpenChange={(next) => onOpenChange(group.id, next)}
            title={
              <>
                {title}
                {rows.length > 0 && (
                  <small className={styles.badge}>{rows.length}</small>
                )}
              </>
            }
          >
            {rows.map(({ criterion, index }) => (
              <CriterionRow
                key={criterion.effectId}
                label={effectLabel(lang, criterion.effectId)}
                criterion={criterion}
                error={failing === index && !check.ok ? check.reason : null}
                onChange={(next) =>
                  onChange((d) => ({
                    ...d,
                    effects: d.effects.map((e) =>
                      e.effectId === next.effectId ? next : e,
                    ),
                  }))
                }
                onRemove={() =>
                  onChange((d) => ({
                    ...d,
                    effects: d.effects.filter(
                      (e) => e.effectId !== criterion.effectId,
                    ),
                  }))
                }
              />
            ))}
            <select
              className={styles.add}
              aria-label={t("panels.hdv.addEffectIn", { group: title })}
              value=""
              disabled={full || available.length === 0}
              onChange={(event) => {
                const id = Number(event.target.value);
                if (event.target.value === "" || !Number.isFinite(id)) return;
                onChange((d) => ({
                  ...d,
                  effects: [...d.effects, { effectId: id, min: 1, max: null }],
                }));
              }}
            >
              <option value="">{t("panels.hdv.addEffect")}</option>
              {available.map((id) => (
                <option key={id} value={id}>
                  {effectLabel(lang, id)}
                </option>
              ))}
            </select>
          </Collapsible>
        );
      })}
    </div>
  );
}

import {
  type ActionStatus,
  type HeroesPreferences,
  type HeroRef,
  type HeroSessionView,
  PLAN_STAGE_LABELS,
  type PreparationSnapshot,
} from "@dc/game-core";
import { type ReactElement, useEffect, useRef, useState } from "react";

import { Button } from "../../components/Button";
import { Checkbox } from "../../components/Checkbox";
import { Collapsible } from "../../components/Collapsible";
import { Dialog } from "../../components/Dialog";
import { Select, type SelectOption } from "../../components/Select";
import { t } from "../../i18n";
import { heroRef, isPlannedMaster } from "../preferences";
import {
  planAvailable,
  type TeamPlanControls,
  usePlanDialog,
} from "./PlanDialog";
import styles from "./ReadySection.module.css";

export interface ReadySectionProps extends TeamPlanControls {
  /** Modo Héroes activo: la sección se abre al activarse. */
  enabled: boolean;
  /** Filas del gestor (`snapshot.sessions`): opciones de «Maestro». */
  sessions: readonly HeroSessionView[];
  /** `heroes.preferences` (`selected`, `master`, `loot`). */
  preferences: HeroesPreferences;
  onPreferencesChange: (next: HeroesPreferences) => void;
  /** «Detener» durante la ejecución (`run(token, { shouldStop })`). */
  onStop?: () => void;
  /** `TeamPreparation.run(includeDrop)` (T10); sin él no sale el enlace de comandos clásicos. */
  onClassicCommands?: (includeDrop: boolean) => void;
  /** `TeamPreparation.snapshot()`: deshabilita el enlace mientras manda comandos. */
  preparation?: PreparationSnapshot | null;
  /** Abierta al montar (por defecto, con el modo activo). */
  defaultOpen?: boolean;
}

const NONE = "";

const refKey = (ref: HeroRef): string => `${ref.profile}\u0000${ref.character}`;

function sameRef(a: HeroRef, b: HeroRef): boolean {
  return a.profile === b.profile && a.character === b.character;
}

/** Icono de estado de un resultado: círculo con marca, raya, aspa o interrogación. */
function StatusIcon({ status }: { status: ActionStatus }): ReactElement {
  const glyph: Record<ActionStatus, string> = {
    confirmed: "M4.5 8.2l2.3 2.3 4.7-4.9",
    already: "M4.8 8h6.4",
    refused: "M5.5 5.5l5 5M10.5 5.5l-5 5",
    uncertain: "M6.2 6.3a1.9 1.9 0 1 1 2.6 1.8c-.6.3-.8.6-.8 1.2M8 11.4v.1",
    partial: "M4.8 8h6.4M8 4.8v6.4",
  };
  return (
    <svg viewBox="0 0 16 16" className={styles.icon} aria-hidden="true">
      <circle cx="8" cy="8" r="7" />
      <path d={glyph[status]} />
    </svg>
  );
}

/**
 * «Listo para salir» del panel Héroes (sprint 20, T11 paso 1; `team-actions.cjs`): maestro
 * previsto, botín, «Preparar la selección» con su diálogo, la etapa en curso con «Detener», la
 * tabla de resultados y el respaldo por comandos clásicos. Presentacional: el planificador llega
 * por props (`TeamPlanControls`).
 */
export function ReadySection({
  enabled,
  sessions,
  preferences,
  onPreferencesChange,
  onStop,
  onClassicCommands,
  preparation = null,
  defaultOpen,
  ...plan
}: ReadySectionProps): ReactElement {
  const [open, setOpen] = useState(defaultOpen ?? enabled);
  const [classic, setClassic] = useState(false);
  const [includeDrop, setIncludeDrop] = useState(false);
  // Se abre al activar el modo (no al montar: manda `defaultOpen`).
  const wasEnabled = useRef(enabled);
  useEffect(() => {
    if (enabled && !wasEnabled.current) setOpen(true);
    wasEnabled.current = enabled;
  }, [enabled]);
  const { start, error, dialog } = usePlanDialog(plan);
  const { planner } = plan;

  // Maestro: sesiones conectadas con personaje; el previsto, aunque no lo esté, sigue en la lista.
  const options: SelectOption<string>[] = [
    { value: NONE, label: t("heroes.ready.masterNone") },
  ];
  const refs = new Map<string, HeroRef>();
  const add = (ref: HeroRef, label: string): void => {
    const key = refKey(ref);
    if (refs.has(key)) return;
    refs.set(key, ref);
    options.push({ value: key, label });
  };
  for (const row of sessions) {
    const ref = heroRef(row);
    if (ref === null) continue;
    if (row.status === "connected" || isPlannedMaster(preferences, row)) {
      add(ref, row.character?.name ?? row.label);
    }
  }
  const master = preferences.master;
  if (master !== null) add(master, master.character);

  const masterSelected =
    master !== null && preferences.selected.some((s) => sameRef(s, master));
  const running = planner?.running ?? false;
  const reason =
    preferences.selected.length === 0 || !masterSelected
      ? t("heroes.ready.needSelection")
      : !planAvailable(plan)
        ? t("heroes.ready.unavailable")
        : null;
  const stage = running ? (planner?.stage ?? null) : null;
  const results = planner?.last ?? [];

  return (
    <Collapsible
      title={t("heroes.ready.title")}
      open={open}
      onOpenChange={setOpen}
    >
      <div className={styles.body} data-heroes="ready">
        <Select
          label={t("heroes.ready.master")}
          options={options}
          value={master === null ? NONE : refKey(master)}
          onValueChange={(value) =>
            onPreferencesChange({
              ...preferences,
              master: refs.get(value) ?? null,
            })
          }
        />
        <Checkbox
          label={t("heroes.ready.loot")}
          checked={preferences.loot}
          onCheckedChange={(loot) =>
            onPreferencesChange({ ...preferences, loot })
          }
        />
        <div className={styles.prepare}>
          <Button
            size="s"
            variant="primary"
            disabled={reason !== null || running}
            aria-description={reason ?? undefined}
            onClick={() => start("prepare")}
          >
            {t("heroes.ready.prepare")}
          </Button>
          {reason !== null && <span className={styles.muted}>{reason}</span>}
        </div>
        {error !== null && (
          <p className={styles.problem} role="alert">
            {error}
          </p>
        )}
        {stage !== null && (
          <div className={styles.stage} data-heroes="plan-stage">
            <div className={styles.stageHead}>
              <span>
                {t("heroes.ready.stage", {
                  index: stage.index,
                  total: stage.total,
                  label: PLAN_STAGE_LABELS[stage.action],
                })}
              </span>
              {onStop !== undefined && (
                <Button size="s" variant="danger" onClick={onStop}>
                  {t("heroes.ready.stop")}
                </Button>
              )}
            </div>
            <div
              className={styles.track}
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={stage.total}
              aria-valuenow={stage.index}
            >
              <div
                className={styles.fill}
                style={{ width: `${(stage.index / stage.total) * 100}%` }}
              />
            </div>
          </div>
        )}
        {results.length > 0 && (
          <table className={styles.results} data-heroes="plan-results">
            <caption className={styles.caption}>
              {t("heroes.ready.results")}
            </caption>
            <thead>
              <tr>
                <th scope="col">{t("heroes.ready.col.name")}</th>
                <th scope="col">{t("heroes.ready.col.stage")}</th>
                <th scope="col">{t("heroes.ready.col.status")}</th>
              </tr>
            </thead>
            {results.map((r) => (
              <tbody key={`${r.id}-${r.action}`} data-status={r.status}>
                <tr>
                  <td className={styles.entryName}>{r.name}</td>
                  <td>{PLAN_STAGE_LABELS[r.action]}</td>
                  <td>
                    <span className={styles.status}>
                      <StatusIcon status={r.status} />
                      {t(`heroes.ready.status.${r.status}`)}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td colSpan={3} className={styles.message}>
                    {r.message}
                  </td>
                </tr>
              </tbody>
            ))}
          </table>
        )}
        {onClassicCommands !== undefined && (
          <button
            type="button"
            className={styles.link}
            disabled={preparation?.running === true || running}
            onClick={() => setClassic(true)}
          >
            {t("heroes.ready.classic")}
          </button>
        )}
        {preparation?.error != null && (
          <p className={styles.problem}>{preparation.error}</p>
        )}
      </div>
      {dialog}
      <Dialog
        open={classic}
        title={t("heroes.ready.classicTitle")}
        description={t("heroes.ready.classicDescription")}
        confirmLabel={t("heroes.ready.classicRun")}
        onCancel={() => setClassic(false)}
        onConfirm={() => {
          setClassic(false);
          onClassicCommands?.(includeDrop);
        }}
      >
        <Checkbox
          label={t("heroes.ready.classicDrop")}
          checked={includeDrop}
          onCheckedChange={setIncludeDrop}
        />
      </Dialog>
    </Collapsible>
  );
}

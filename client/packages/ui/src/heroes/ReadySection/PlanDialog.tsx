import {
  PLAN_STAGE_LABELS,
  type PlanKind,
  type PlannerSnapshot,
  type PlanPrepareResult,
  type PlanView,
} from "@dc/game-core";
import { type ReactElement, useCallback, useEffect, useState } from "react";

import { Dialog } from "../../components/Dialog";
import { t } from "../../i18n";
import styles from "./ReadySection.module.css";

/**
 * Lo que necesitan las secciones que preparan un plan (`ReadySection` y «Agrupar en este mapa» de
 * `FollowSection`): la instantánea del planificador (`useHeroTeam().plan`, T6) y sus acciones.
 * Sin `planner` ni `onPlan`, los botones salen deshabilitados con el motivo.
 */
export interface TeamPlanControls {
  /** `useHeroTeam().plan`; `null` si el host aún no tiene planificador. */
  planner: PlannerSnapshot | null;
  /** `TeamPlanner.plan(kind)`: prepara (y guarda) el plan. */
  onPlan?: (kind: PlanKind) => PlanPrepareResult;
  /** `TeamPlanner.run(token)`; el resultado llega por `planner`. */
  onRun?: (token: string) => void;
  /** `TeamPlanner.cancel(token)` al pulsar «Cancelar». */
  onCancelPlan?: (token: string) => void;
  /** Reloj de la cuenta atrás «Caduca en N s» (por defecto `Date.now`). */
  now?: () => number;
}

export function planAvailable(controls: TeamPlanControls): boolean {
  return controls.planner !== null && controls.onPlan !== undefined;
}

function secondsLeft(plan: PlanView, now: () => number): number {
  return Math.max(0, Math.ceil((plan.expiresAt - now()) / 1000));
}

interface PlanDialogProps {
  plan: PlanView | null;
  now: () => number;
  onCancel: () => void;
  onRun: () => void;
}

/**
 * Confirmación de un plan (sprint 20, T11 paso 1): `Dialog` de 420 con una fila por héroe
 * (nombre, etiqueta y, si lo hay, el problema en `--c-danger`), la cuenta atrás y «Ejecutar»,
 * deshabilitado si ninguna entrada puede participar o si el plan caducó.
 */
export function PlanDialog({
  plan,
  now,
  onCancel,
  onRun,
}: PlanDialogProps): ReactElement {
  const [, setTick] = useState(0);
  const open = plan !== null;
  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [open]);

  const seconds = plan === null ? 0 : secondsLeft(plan, now);
  const usable = plan?.entries.some((e) => e.problem === null) ?? false;
  return (
    <Dialog
      open={open}
      title={plan === null ? "" : t(`heroes.plan.title.${plan.kind}`)}
      description={
        plan === null
          ? undefined
          : plan.stages.map((s) => PLAN_STAGE_LABELS[s]).join(" · ")
      }
      confirmLabel={t("heroes.plan.run")}
      cancelLabel={t("heroes.plan.cancel")}
      confirmDisabled={!usable || seconds === 0}
      onCancel={onCancel}
      onConfirm={onRun}
    >
      {plan !== null && (
        <div className={styles.plan} data-heroes="plan-dialog">
          <ul className={styles.entries}>
            {plan.entries.map((entry) => (
              <li
                key={entry.id}
                className={styles.entry}
                data-problem={entry.problem === null ? undefined : ""}
              >
                <span className={styles.entryName}>{entry.name}</span>
                {entry.label !== entry.name && (
                  <span className={styles.muted}>{entry.label}</span>
                )}
                {entry.problem !== null && (
                  <span className={styles.problem}>{entry.problem}</span>
                )}
              </li>
            ))}
          </ul>
          <p
            className={seconds === 0 ? styles.problem : styles.muted}
            data-plan-expiry=""
          >
            {seconds === 0
              ? t("heroes.plan.expired")
              : t("heroes.plan.expires", { seconds })}
          </p>
        </div>
      )}
    </Dialog>
  );
}

/**
 * Flujo «preparar → confirmar → ejecutar» compartido por las dos secciones: `start(kind)` llama a
 * `onPlan` y abre el diálogo con el plan devuelto (o deja el error para mostrarlo).
 */
export function usePlanDialog(controls: TeamPlanControls): {
  start: (kind: PlanKind) => void;
  error: string | null;
  dialog: ReactElement;
} {
  const { planner, onPlan, onRun, onCancelPlan, now = Date.now } = controls;
  const [pending, setPending] = useState<PlanView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const start = useCallback(
    (kind: PlanKind) => {
      if (onPlan === undefined) return;
      const result = onPlan(kind);
      if (result.ok) {
        setError(null);
        setPending(result.plan);
      } else {
        setError(result.error);
      }
    },
    [onPlan],
  );
  // La instantánea manda si sigue siendo el mismo plan (el planificador guarda uno a la vez).
  const shown =
    pending !== null && planner?.plan?.token === pending.token
      ? planner.plan
      : pending;
  const dialog = (
    <PlanDialog
      plan={shown}
      now={now}
      onCancel={() => {
        if (shown !== null) onCancelPlan?.(shown.token);
        setPending(null);
      }}
      onRun={() => {
        if (shown !== null) onRun?.(shown.token);
        setPending(null);
      }}
    />
  );
  return { start, error, dialog };
}

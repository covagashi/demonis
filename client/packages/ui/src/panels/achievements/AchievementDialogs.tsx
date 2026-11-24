/**
 * Diálogos de la ventana Logros (sprint 27, T6): detalle de un logro (520×480) y cofre de
 * recompensas (480×440). Los textos del servidor (nombres, objetivos, recompensas) llegan
 * ya traducidos por `AchievementsHost` (sprint 63, `demonis/achievements/texts.es.json`).
 */

import type { AchievementDetail, AchievementRewards } from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { Button } from "../../components/Button";
import { Checkbox } from "../../components/Checkbox";
import { Dialog } from "../../components/Dialog";
import { t } from "../../i18n";
import styles from "./AchievementDialogs.module.css";

function Bar({ value, count }: { value: number; count: number }): ReactElement {
  const percent =
    count > 0 ? Math.min(100, Math.floor((100 * value) / count)) : 0;
  return (
    <span
      className={styles.bar}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <span className={styles.fill} style={{ width: `${percent}%` }} />
    </span>
  );
}

function Skeleton({ rows }: { rows: number }): ReactElement {
  return (
    <div className={styles.skeleton} aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: esqueleto fijo sin identidad
        <span key={i} className={styles.skeletonLine} />
      ))}
    </div>
  );
}

function Failure({ onRetry }: { onRetry: () => void }): ReactElement {
  return (
    <div className={styles.failure} role="alert">
      <span>{t("panels.achievements.error")}</span>
      <Button variant="primary" size="s" onClick={onRetry}>
        {t("panels.achievements.retry")}
      </Button>
    </div>
  );
}

export interface AchievementDetailDialogProps {
  /** Id del logro abierto. */
  id: number;
  /** Nombre de la fila pulsada, mientras llega el detalle. */
  name: string;
  /** `state.demonis.achievements.detail`; solo vale si su `id` es el pedido. */
  detail: AchievementDetail | null;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onClose: () => void;
}

export function AchievementDetailDialog({
  id,
  name,
  detail,
  loading,
  error,
  onRetry,
  onClose,
}: AchievementDetailDialogProps): ReactElement {
  const fresh = detail !== null && detail.id === id ? detail : null;
  return (
    <Dialog
      open
      onCancel={onClose}
      onConfirm={onClose}
      hideConfirm
      confirmLabel=""
      cancelLabel={t("panels.achievements.close")}
      title={fresh?.name ?? name}
      width={520}
      minHeight={480}
      popupProps={{ "data-testid": "ach-detail" }}
    >
      {fresh === null ? (
        error ? (
          <Failure onRetry={onRetry} />
        ) : (
          <Skeleton rows={loading ? 5 : 3} />
        )
      ) : (
        <div className={styles.detail}>
          <span className={styles.state} data-state={fresh.state}>
            {t(`panels.achievements.status.${fresh.state}`)}
          </span>
          <p className={styles.description}>{fresh.description}</p>
          <h4 className={styles.heading}>
            {t("panels.achievements.detail.objectives")}
          </h4>
          {fresh.objectives.length === 0 ? (
            <p className={styles.muted}>
              {t("panels.achievements.detail.noObjectives")}
            </p>
          ) : (
            <ul className={styles.objectives}>
              {fresh.objectives.map((o) => (
                <li key={`${o.label}|${o.value}|${o.count}`}>
                  <span className={styles.objectiveText}>
                    <span>{o.label}</span>
                    {o.count > 0 && (
                      <b>
                        {o.value} / {o.count}
                      </b>
                    )}
                  </span>
                  {o.count > 0 && <Bar value={o.value} count={o.count} />}
                </li>
              ))}
            </ul>
          )}
          <h4 className={styles.heading}>
            {t("panels.achievements.detail.reward")}
          </h4>
          <p className={styles.reward}>{fresh.reward}</p>
          <h4 className={styles.heading}>
            {t("panels.achievements.detail.scope")}
          </h4>
          <p>{fresh.scope}</p>
          {fresh.conditions.length > 0 && (
            <>
              <h4 className={styles.heading}>
                {t("panels.achievements.detail.conditions")}
              </h4>
              <ul className={styles.conditions}>
                {fresh.conditions.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </Dialog>
  );
}

export interface AchievementRewardsDialogProps {
  /** `state.demonis.achievements.rewards`; `null` hasta que llega el primer `ZHA|R`. */
  rewards: AchievementRewards | null;
  /** Resumen del último lote (`lot`); `null` si no hay. */
  lastSummary: string | null;
  loading: boolean;
  error: boolean;
  /** En combate no se puede recuperar. */
  disabled: boolean;
  onRetry: () => void;
  onClaim: (id: number) => void;
  onClaimAll: (ids: number[]) => void;
  onClose: () => void;
}

export function AchievementRewardsDialog({
  rewards,
  lastSummary,
  loading,
  error,
  disabled,
  onRetry,
  onClaim,
  onClaimAll,
  onClose,
}: AchievementRewardsDialogProps): ReactElement {
  // Todas marcadas por defecto: se guardan solo las desmarcadas.
  const [unchecked, setUnchecked] = useState<ReadonlySet<number>>(new Set());
  const entries = rewards?.entries ?? [];
  const checked = entries.filter((e) => !unchecked.has(e.id)).map((e) => e.id);
  const toggle = (id: number, on: boolean): void =>
    setUnchecked((prev) => {
      const next = new Set(prev);
      if (on) next.delete(id);
      else next.add(id);
      return next;
    });
  return (
    <Dialog
      open
      onCancel={onClose}
      onConfirm={() => onClaimAll(checked)}
      confirmLabel={t("panels.achievements.rewards.recoverAll")}
      confirmDisabled={disabled || checked.length === 0 || loading}
      cancelLabel={t("panels.achievements.close")}
      title={t("panels.achievements.rewards.title")}
      width={480}
      minHeight={440}
      popupProps={{ "data-testid": "ach-rewards" }}
    >
      {rewards === null ? (
        error ? (
          <Failure onRetry={onRetry} />
        ) : (
          <Skeleton rows={4} />
        )
      ) : (
        <div className={styles.rewards}>
          {entries.length === 0 ? (
            <p className={styles.muted}>
              {t("panels.achievements.rewards.empty")}
            </p>
          ) : (
            <ul className={styles.rewardList}>
              {entries.map((e) => (
                <li key={e.id} data-testid="ach-reward-row">
                  <Checkbox
                    label={
                      <span className={styles.rewardText}>
                        <b>{e.name}</b>
                        <span>{e.reward}</span>
                      </span>
                    }
                    checked={!unchecked.has(e.id)}
                    onCheckedChange={(on) => toggle(e.id, on)}
                  />
                  <Button
                    size="s"
                    variant="primary"
                    disabled={disabled}
                    aria-label={`${t("panels.achievements.rewards.recover")} ${e.name}`}
                    onClick={() => onClaim(e.id)}
                  >
                    {t("panels.achievements.rewards.recover")}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {lastSummary !== null && (
            <p className={styles.summary} role="status">
              {t("panels.achievements.rewards.lastBatch", {
                summary: lastSummary,
              })}
            </p>
          )}
          {disabled && (
            <p className={styles.muted}>
              {t("panels.achievements.claimFight")}
            </p>
          )}
        </div>
      )}
    </Dialog>
  );
}

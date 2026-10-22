import type { ReactElement } from "react";

import { t } from "../../i18n";
import styles from "./FightClock.module.css";

export interface FightClockProps {
  /** Ms que quedan; `null` = reloj vacío («–»). */
  remainingMs: number | null;
  /** Duración total para el anillo; `null` o 0 = anillo lleno. */
  totalMs: number | null;
  className?: string;
}

// Anillo en un viewBox de 54: radio 23 (maqueta v10, `.cb-clock`).
const R = 23;
const LENGTH = 2 * Math.PI * R;

/**
 * Reloj redondo de la pelea (maqueta v10): disco oscuro con los segundos y un anillo naranja que
 * se vacía. Lo usan la cuenta atrás de la colocación y el turno.
 */
export function FightClock({
  remainingMs,
  totalMs,
  className,
}: FightClockProps): ReactElement {
  const seconds =
    remainingMs === null ? null : Math.max(0, Math.ceil(remainingMs / 1000));
  const ratio =
    remainingMs === null
      ? 0
      : totalMs === null || totalMs <= 0
        ? 1
        : Math.min(1, Math.max(0, remainingMs / totalMs));
  return (
    <div
      className={[styles.clock, className].filter(Boolean).join(" ")}
      role="timer"
      aria-label={seconds === null ? undefined : t("fight.clock", { seconds })}
      data-seconds={seconds ?? undefined}
    >
      <svg viewBox="0 0 54 54" className={styles.svg} aria-hidden="true">
        <circle className={styles.track} cx="27" cy="27" r={R} />
        {ratio > 0 && (
          <circle
            className={styles.ring}
            cx="27"
            cy="27"
            r={R}
            strokeDasharray={`${LENGTH * ratio} ${LENGTH}`}
          />
        )}
      </svg>
      <b className={styles.value}>{seconds ?? "–"}</b>
    </div>
  );
}

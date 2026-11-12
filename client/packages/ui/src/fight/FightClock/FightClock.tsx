import type { ReactElement } from "react";

import { t } from "../../i18n";
import styles from "./FightClock.module.css";

export interface FightClockProps {
  /** Ms que quedan; `null` = reloj vacío («–»). */
  remainingMs: number | null;
  /** Duración total para el anillo; `null` o 0 = anillo lleno. */
  totalMs: number | null;
  /**
   * `disc` (por defecto): disco oscuro con los segundos (maqueta v10). `ring` (sprint 54, maqueta
   * v16b `.turn .big svg.r`): solo el anillo, sin cifra, alrededor del botón de turno; su color sale
   * de `--clock-ring` (blanco si no se da).
   */
  variant?: "disc" | "ring";
  className?: string | undefined;
}

// Disco en un viewBox de 54, radio 23 (maqueta v10, `.cb-clock`); anillo en uno de 100, radio 46
// (maqueta v16b, `ring()`).
const DISC_R = 23;
const RING_R = 46;

/**
 * Reloj de la pelea: disco con los segundos y un anillo naranja que se vacía (la cuenta atrás de la
 * colocación y el turno hasta el sprint 53) o, con `variant="ring"`, solo el anillo del botón de
 * turno del HUD flotante (sprint 54). Siempre es un `timer` con los segundos en `data-seconds`.
 */
export function FightClock({
  remainingMs,
  totalMs,
  variant = "disc",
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
  const ring = variant === "ring";
  const size = ring ? 100 : 54;
  const r = ring ? RING_R : DISC_R;
  const length = 2 * Math.PI * r;
  return (
    <div
      className={[styles.clock, className].filter(Boolean).join(" ")}
      role="timer"
      aria-label={seconds === null ? undefined : t("fight.clock", { seconds })}
      data-seconds={seconds ?? undefined}
      data-variant={variant}
    >
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className={styles.svg}
        aria-hidden="true"
      >
        <circle className={styles.track} cx={size / 2} cy={size / 2} r={r} />
        {ratio > 0 && (
          <circle
            className={styles.ring}
            cx={size / 2}
            cy={size / 2}
            r={r}
            strokeDasharray={`${length * ratio} ${length}`}
          />
        )}
      </svg>
      {!ring && <b className={styles.value}>{seconds ?? "–"}</b>}
    </div>
  );
}

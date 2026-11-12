import type { ReactElement, ReactNode } from "react";

import { FightIcon } from "../FightActions";
import { FightClock } from "../FightClock";
import styles from "./TurnButton.module.css";

export interface TurnButtonProps {
  /**
   * `mine`: naranja (mi turno); `ready`: verde («Listo» de la colocación); `off`: gris (turno ajeno,
   * espectador, ya listo o pasando).
   */
  tone: "mine" | "ready" | "off";
  /** Texto del botón y su nombre accesible («Pasar turno», «Listo», «Esperando»). */
  label: string;
  /** Nombre accesible si no es el texto (en el turno ajeno, «Pasar turno» deshabilitado). */
  accessibleLabel?: string;
  /** Pastilla de encima («Tu turno · 23 s»); `null` = sin pastilla. */
  pill: ReactNode;
  /** La pastilla es un aviso que se lee (`role="status"`), como «Esperando a los demás…». */
  pillStatus?: boolean;
  icon: "pass" | "check";
  /** Tiempo para el anillo; `null` en `remainingMs` = anillo vacío; sin reloj (duelo), `clock: false`. */
  remainingMs: number | null;
  totalMs: number | null;
  clock?: boolean;
  /** Color del anillo: blanco (por defecto) o el del equipo de quien juega. */
  ring?: "white" | "own" | "rival";
  /** `aria-disabled`: se ve, pero no hace nada al pulsarlo. */
  disabled?: boolean;
  /** Para interruptores («Listo» / «No listo»). */
  pressed?: boolean;
  onClick?: () => void;
  /** Atributos `data-*` del botón. */
  data?: Readonly<Record<`data-${string}`, string>>;
}

/**
 * Botón de turno redondo de 92 abajo a la derecha (sprint 54, maqueta v16b `.turn`): el tiempo que
 * queda como anillo (`FightClock` en variante `ring`), el disco con icono y texto, y encima una
 * pastilla con quién juega y los segundos. Lo usan `TurnControls` («Pasar turno», «Esperando») y
 * `PlacementBar` («Listo», «No listo»).
 */
export function TurnButton({
  tone,
  label,
  accessibleLabel,
  pill,
  pillStatus = false,
  icon,
  remainingMs,
  totalMs,
  clock = true,
  ring = "white",
  disabled = false,
  pressed,
  onClick,
  data,
}: TurnButtonProps): ReactElement {
  return (
    <div className={styles.turn} data-tone={tone} data-ring={ring}>
      {pill !== null && (
        <span
          className={styles.pill}
          {...(pillStatus ? { role: "status" } : {})}
        >
          {pill}
        </span>
      )}
      <div className={styles.big}>
        {clock && (
          <FightClock
            variant="ring"
            className={styles.clock}
            remainingMs={remainingMs}
            totalMs={totalMs}
          />
        )}
        <button
          type="button"
          className={styles.inner}
          aria-label={accessibleLabel}
          aria-disabled={disabled || undefined}
          aria-pressed={pressed}
          onClick={() => {
            if (!disabled) onClick?.();
          }}
          {...data}
        >
          <FightIcon name={icon} className={styles.icon} />
          <span className={styles.text}>{label}</span>
        </button>
      </div>
    </div>
  );
}

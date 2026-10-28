import type { ReactElement, ReactNode } from "react";

import { formatNumber } from "../../format";
import { t } from "../../i18n";
import styles from "./Gauge.module.css";

export type GaugeKind = "hp" | "energy" | "pods" | "xp";

export interface GaugeProps {
  value: number;
  max: number;
  kind: GaugeKind;
  /** Prefijo del texto, por ejemplo «PV»: «PV 1 176 / 1 176». */
  label?: string;
  /** Texto completo de la barra; sustituye a «<label> <valor> / <máximo>» (descargas, sprint 31). */
  text?: string;
  /** Nombre accesible si no hay `label`. */
  ariaLabel?: string;
  icon?: ReactNode;
  /**
   * `bar` (por defecto), `ring` (anillo del corazón del HUD, sprint 16) o `slim` (barra de 6 con
   * el icono y el texto encima, tarjetas del panel Héroes, sprint 19).
   */
  variant?: "bar" | "ring" | "slim";
  className?: string;
}

/** Fracción llena en [0, 1]; `max <= 0` pinta la barra vacía sin dividir por cero. */
export function gaugeRatio(value: number, max: number): number {
  if (!(max > 0) || !Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value / max));
}

// Anillo en un viewBox de 100: radio 42 y trazo 10.
const RING_R = 42;
const RING_LENGTH = 2 * Math.PI * RING_R;

/** Barra o anillo de medida con rol `meter` (sprint 15, T2). */
export function Gauge({
  value,
  max,
  kind,
  label,
  text: textOverride,
  ariaLabel,
  icon,
  variant = "bar",
  className,
}: GaugeProps): ReactElement {
  const ratio = gaugeRatio(value, max);
  const amount = t("ui.gauge.value", {
    value: formatNumber(value),
    max: formatNumber(max),
  });
  const text =
    textOverride ?? (label === undefined ? amount : `${label} ${amount}`);
  const common = {
    role: "meter",
    "aria-valuenow": value,
    "aria-valuemin": 0,
    "aria-valuemax": Math.max(0, max),
    "aria-valuetext": text,
    "aria-label": ariaLabel ?? label,
    "data-kind": kind,
  } as const;
  if (variant === "ring") {
    return (
      <div
        {...common}
        className={[styles.ring, className].filter(Boolean).join(" ")}
      >
        <svg
          viewBox="0 0 100 100"
          className={styles.ringSvg}
          aria-hidden="true"
        >
          <circle className={styles.ringTrack} cx="50" cy="50" r={RING_R} />
          {ratio > 0 && (
            <circle
              className={styles.ringFill}
              cx="50"
              cy="50"
              r={RING_R}
              strokeDasharray={`${RING_LENGTH * ratio} ${RING_LENGTH}`}
            />
          )}
        </svg>
        <span className={styles.ringText}>
          <span className={styles.ringValue}>{formatNumber(value)}</span>
          <span className={styles.ringMax}>{formatNumber(max)}</span>
        </span>
      </div>
    );
  }
  if (variant === "slim") {
    return (
      <div
        {...common}
        className={[
          styles.slim,
          icon === undefined ? styles.slimBare : undefined,
          className,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {icon !== undefined && (
          <span className={styles.slimIcon} aria-hidden="true">
            {icon}
          </span>
        )}
        <span className={styles.slimText}>{text}</span>
        <div className={styles.slimTrack}>
          <div className={styles.fill} style={{ width: `${ratio * 100}%` }} />
        </div>
      </div>
    );
  }
  return (
    <div
      {...common}
      className={[styles.bar, className].filter(Boolean).join(" ")}
    >
      {icon !== undefined && (
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
      )}
      <div className={styles.track}>
        <div className={styles.fill} style={{ width: `${ratio * 100}%` }} />
        <span className={styles.text}>{text}</span>
      </div>
    </div>
  );
}

import type { ReactElement } from "react";

import { gaugeRatio } from "../../components/Gauge";
import { Tooltip } from "../../components/Tooltip";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import { HudTip } from "../HudTip";
import styles from "./HeartGauge.module.css";

export interface HeartGaugeProps {
  /** Resultado de `selectDisplayedHp`; `null` sin estadísticas (corazón vacío). */
  hp: { current: number; max: number } | null;
  className?: string;
}

// Anillo de radio 52 en un viewBox de 132: circunferencia 2 * pi * 52.
const RING_LENGTH = 326.7;

/** Corazón de vida del banner (sprint 16, T4): anillo `--c-hp-ring` y corazón con degradado. */
export function HeartGauge({ hp, className }: HeartGaugeProps): ReactElement {
  const value = hp?.current ?? 0;
  const max = hp?.max ?? 0;
  const ratio = gaugeRatio(value, max);
  const amount = t("ui.gauge.value", {
    value: formatNumber(value),
    max: formatNumber(max),
  });
  // Como `Gauge`: role="meter" sobre un contenedor con SVG y texto propios (<meter> no los admite).
  const meter = {
    role: "meter",
    "aria-label": t("hud.heart.label"),
    "aria-valuenow": value,
    "aria-valuemin": 0,
    "aria-valuemax": Math.max(0, max),
    "aria-valuetext": amount,
    "data-kind": "hp",
  } as const;
  return (
    <Tooltip
      content={
        <HudTip
          title={t("hud.heart.label")}
          detail={t("hud.heart.tooltip", {
            value: formatNumber(value),
            max: formatNumber(max),
          })}
        />
      }
    >
      <div
        {...meter}
        className={[styles.heart, className].filter(Boolean).join(" ")}
      >
        <svg
          viewBox="-66 -66 132 132"
          className={styles.svg}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="hud-heart-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" className={styles.stopLight} />
              <stop offset="1" className={styles.stopDark} />
            </linearGradient>
          </defs>
          <circle r="58" className={styles.disc} />
          <circle r="52" className={styles.track} />
          {ratio > 0 && (
            <circle
              r="52"
              className={styles.ring}
              transform="rotate(-90)"
              strokeDasharray={`${RING_LENGTH * ratio} ${RING_LENGTH}`}
            />
          )}
          <path
            className={styles.heartShape}
            d="M0 38 C-46 8 -50 -24 -27 -36 C-13 -43 -2 -34 0 -25 C2 -34 13 -43 27 -36 C50 -24 46 8 0 38Z"
          />
          <path
            className={styles.shine}
            d="M-30 -24 C-24 -32 -14 -32 -10 -28"
          />
        </svg>
        <span className={styles.num}>
          <b className={styles.value}>{formatNumber(value)}</b>
          <span className={styles.max}>{formatNumber(max)}</span>
        </span>
      </div>
    </Tooltip>
  );
}

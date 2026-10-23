/**
 * Marcador de raza de una montura (sprint 24, T9; pregunta abierta 3). El sprite 7002 horneado no
 * trae las zonas de color por separado en `assets-out`, así que el retrato y los iconos de las filas
 * se pintan con los colores de la raza (`RI` de `rides`: `c1`, `c2`, `c3`; `-1` deja el color
 * original, que aquí es el beige del pergamino).
 */

import type { ReactElement } from "react";

import { t } from "../../i18n";
import styles from "./RaceSwatch.module.css";

const NEUTRAL = "#c9b77a";

/** `0xRRGGBB` a `#rrggbb`; `-1` y lo que no sea un color dan `fallback`. */
export function raceColorCss(
  value: number | undefined,
  fallback = NEUTRAL,
): string {
  if (value === undefined || !Number.isInteger(value) || value < 0) {
    return fallback;
  }
  return `#${(value & 0xffffff).toString(16).padStart(6, "0")}`;
}

export interface RaceSwatchProps {
  colors: readonly [number, number, number] | null;
  /** `portrait` (160) o `icon` (36). */
  size: "portrait" | "icon";
}

export function RaceSwatch({ colors, size }: RaceSwatchProps): ReactElement {
  const a = raceColorCss(colors?.[0]);
  const b = raceColorCss(colors?.[1], a);
  const c = raceColorCss(colors?.[2], b);
  return (
    <span
      className={size === "portrait" ? styles.portrait : styles.icon}
      role="img"
      aria-label={t("mount.portrait")}
      data-testid="race-swatch"
      style={{
        background: `linear-gradient(135deg, ${a} 0 38%, ${b} 38% 70%, ${c} 70% 100%)`,
      }}
    >
      {size === "portrait" && (
        <svg viewBox="0 0 100 100" className={styles.bird} aria-hidden="true">
          <path d="M30 78c-2-14 4-26 12-34-3-6-3-13 2-18 6-5 15-3 18 3l12 4-11 5c4 10 2 22-6 30l1 14h-6l-3-12h-8l-3 12h-6l-2-12c-3-1-6-3-10-6Z" />
        </svg>
      )}
    </span>
  );
}

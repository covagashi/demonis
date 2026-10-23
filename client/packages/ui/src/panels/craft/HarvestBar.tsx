/**
 * Barra de recolección y texto flotante (sprint 24, T8; `GA;501`, `IQ`). Capa de UI sobre el
 * mundo: la app (`HarvestLayer`) le da `harvest` de `world.harvest`, el reloj de la sesión y una
 * función `anchor` con la posición del personaje en el lienzo (px CSS); sin ancla, se centra. La
 * barra mide 64×6 y vive `durationMs`; el «+N <recurso>» sube durante `HARVEST_GAIN_MS` tras el
 * `IQ`.
 */

import type { HarvestState } from "@dc/game-core";
import {
  type CSSProperties,
  type ReactElement,
  useEffect,
  useState,
} from "react";

import { t } from "../../i18n";
import styles from "./HarvestBar.module.css";

/** Cuánto sigue visible el «+N <recurso>» tras terminar. */
export const HARVEST_GAIN_MS = 1600;
const TICK_MS = 50;

export interface HarvestBarProps {
  harvest: HarvestState;
  /** Reloj de la sesión (`Clock.now`). */
  now: () => number;
  /** Posición del personaje en px CSS del lienzo; `null` o ausente: centro del mundo. */
  anchor?: () => { x: number; y: number } | null;
  /** Nombre del recurso obtenido, si se sabe. */
  resourceName?: string | null;
}

export function HarvestBar({
  harvest,
  now,
  anchor,
  resourceName = null,
}: HarvestBarProps): ReactElement | null {
  const [clock, setClock] = useState(() => now());
  const [point, setPoint] = useState(() => anchor?.() ?? null);
  useEffect(() => {
    const tick = (): void => {
      setClock(now());
      setPoint(anchor?.() ?? null);
    };
    tick();
    const id = setInterval(tick, TICK_MS);
    return () => clearInterval(id);
  }, [now, anchor]);

  const elapsed = clock - harvest.startedAt;
  const running =
    harvest.endedAt === null && elapsed < harvest.durationMs && elapsed >= 0;
  const gain =
    harvest.lastGain !== null &&
    harvest.endedAt !== null &&
    clock - harvest.endedAt < HARVEST_GAIN_MS;
  if (!running && !gain) return null;

  const ratio =
    harvest.durationMs > 0
      ? Math.min(1, Math.max(0, elapsed / harvest.durationMs))
      : 1;
  const percent = Math.round(ratio * 100);
  const style: CSSProperties =
    point === null
      ? { left: "50%", top: "40%" }
      : { left: `${point.x}px`, top: `${point.y}px` };
  const gainAge =
    harvest.endedAt === null ? 0 : Math.max(0, clock - harvest.endedAt);
  return (
    <div className={styles.root} style={style} data-testid="harvest-layer">
      {running && (
        <div
          className={styles.bar}
          role="progressbar"
          aria-label={t("harvest.bar")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <i style={{ width: `${percent}%` }} />
        </div>
      )}
      {gain && harvest.lastGain !== null && (
        <div
          className={styles.gain}
          role="status"
          style={{
            transform: `translate(-50%, ${-Math.round((gainAge / HARVEST_GAIN_MS) * 28)}px)`,
            opacity: 1 - gainAge / HARVEST_GAIN_MS,
          }}
        >
          {resourceName === null
            ? t("harvest.gainPlain", { n: harvest.lastGain })
            : t("harvest.gain", { n: harvest.lastGain, name: resourceName })}
        </div>
      )}
    </div>
  );
}

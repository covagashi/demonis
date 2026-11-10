import type { TimelineRow } from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { t } from "../../i18n";
import { useNow } from "../FightClock";
import styles from "./TurnTimeline.module.css";

export interface TurnTimelineProps {
  sessionId: string;
  /** `selectTimeline(state, lang)`; vacía = oculta (antes de `GTL`). */
  rows: readonly TimelineRow[];
  /** `FightState.turn.startedAt` y `durationMs` para el anillo del actual; `null` sin turno. */
  turnStartedAt: number | null;
  turnDurationMs: number | null;
  /** Reloj de la sesión; por defecto `Date.now`. */
  now?: () => number;
  /** Contadores de bonus (verde) y malus (rojo) por luchador (maqueta v10). */
  buffCounts?: ReadonlyMap<number, { bonus: number; malus: number }>;
  /** URL del retrato (artwork de clase o de monstruo); `null` = iniciales sobre el color de equipo. */
  portrait?: (row: TimelineRow) => string | null;
  /**
   * Clic en un elemento (sprint 50, H42; `TimelineItem.onRelease`): la app apunta el hechizo
   * elegido o centra la cámara y abre la ficha del luchador.
   */
  onSelect?: (id: number) => void;
  /** Ratón sobre un elemento o fuera (`null`): la app enseña la ficha junto al luchador. */
  onHover?: (id: number | null) => void;
  /**
   * Equipo de quien juega (`selectPlayedTeam`): el propio sale azul y el rival rojo (maqueta v10);
   * sin él (espectador), por índice como el Flash.
   */
  ownTeam?: 0 | 1 | null;
}

/** Luchadores visibles a la vez; con más, flechas de desplazamiento. */
export const TIMELINE_PAGE = 16;

function initials(name: string): string {
  const words = name.split(/\s+/).filter((w) => w !== "");
  return words
    .slice(0, 2)
    .map((w) => Array.from(w)[0] ?? "")
    .join("")
    .toUpperCase();
}

function Portrait({
  url,
  row,
}: {
  url: string | null;
  row: TimelineRow;
}): ReactElement {
  const [failed, setFailed] = useState<string | null>(null);
  if (row.hidden) {
    return <span className={styles.unknown}>?</span>;
  }
  if (url === null || failed === url) {
    return <span className={styles.initials}>{initials(row.name)}</span>;
  }
  return (
    <img
      className={styles.portrait}
      src={url}
      alt=""
      draggable={false}
      onError={() => setFailed(url)}
    />
  );
}

/**
 * Línea de turnos (sprint 18, T5; maqueta v10 «Mi turno», arriba a la derecha del mundo): una
 * tarjeta por luchador vivo en orden de turno con el retrato, el borde y la barra de vida del color
 * de su equipo (propio azul y rival rojo con `ownTeam`; si no, `TEAMS_COLOR_LIFE_BAR` por índice) y los contadores de bonus y malus; la actual, más grande,
 * con borde `--c-accent` y el anillo del reloj del turno; la jugada, con un punto `--c-accent`.
 */
export function TurnTimeline({
  sessionId,
  rows,
  turnStartedAt,
  turnDurationMs,
  now = Date.now,
  buffCounts,
  portrait,
  onSelect,
  onHover,
  ownTeam = null,
}: TurnTimelineProps): ReactElement | null {
  const running =
    rows.length > 0 && turnStartedAt !== null && turnDurationMs !== null;
  const time = useNow(now, running);
  const [offset, setOffset] = useState(0);
  if (rows.length === 0) return null;
  const ratio =
    turnStartedAt === null || turnDurationMs === null || turnDurationMs <= 0
      ? 0
      : Math.min(
          1,
          Math.max(0, (turnStartedAt + turnDurationMs - time) / turnDurationMs),
        );
  const paged = rows.length > TIMELINE_PAGE;
  const maxOffset = Math.max(0, rows.length - TIMELINE_PAGE);
  const start = Math.min(offset, maxOffset);
  const visible = paged ? rows.slice(start, start + TIMELINE_PAGE) : rows;
  return (
    <div
      className={styles.timeline}
      data-session={sessionId}
      data-fight="turn-timeline"
    >
      {paged && (
        <button
          type="button"
          className={styles.arrow}
          aria-label={t("fight.timeline.prev")}
          aria-disabled={start === 0 || undefined}
          onClick={() => setOffset(Math.max(0, start - 1))}
        >
          ‹
        </button>
      )}
      <ul className={styles.list} aria-label={t("fight.timeline")}>
        {visible.map((row) => {
          const counts = buffCounts?.get(row.id);
          const hpRatio =
            row.hp === null || row.hpMax === null || row.hpMax <= 0
              ? 0
              : Math.min(1, Math.max(0, row.hp / row.hpMax));
          const label = row.hidden
            ? t("fight.timeline.hidden")
            : row.hp !== null && row.hpMax !== null
              ? t("fight.timeline.itemHp", {
                  name: row.name,
                  level: row.level,
                  hp: row.hp,
                  hpMax: row.hpMax,
                })
              : t("fight.timeline.item", { name: row.name, level: row.level });
          return (
            <li key={row.id} className={styles.item}>
              <button
                type="button"
                className={styles.card}
                data-fighter={row.id}
                data-team={row.team}
                data-side={
                  ownTeam === null
                    ? undefined
                    : row.team === ownTeam
                      ? "own"
                      : "rival"
                }
                data-current={row.current || undefined}
                data-played={row.isPlayed || undefined}
                data-hidden={row.hidden || undefined}
                aria-current={row.current ? "step" : undefined}
                aria-label={label}
                onClick={() => onSelect?.(row.id)}
                onPointerEnter={() => onHover?.(row.id)}
                onPointerLeave={() => onHover?.(null)}
              >
                <span className={styles.pic}>
                  <Portrait url={portrait?.(row) ?? null} row={row} />
                </span>
                <span className={styles.hp}>
                  <i
                    className={styles.hpFill}
                    style={{ width: `${hpRatio * 100}%` }}
                  />
                </span>
                {counts !== undefined &&
                  (counts.bonus > 0 || counts.malus > 0) && (
                    <span className={styles.counts}>
                      {counts.bonus > 0 && (
                        <i
                          className={styles.bonus}
                          title={t("fight.timeline.bonus", {
                            count: counts.bonus,
                          })}
                        >
                          {counts.bonus}
                        </i>
                      )}
                      {counts.malus > 0 && (
                        <i
                          className={styles.malus}
                          title={t("fight.timeline.malus", {
                            count: counts.malus,
                          })}
                        >
                          {counts.malus}
                        </i>
                      )}
                    </span>
                  )}
                {row.isPlayed && <span className={styles.played} />}
              </button>
              {row.current && (
                <svg
                  className={styles.ring}
                  viewBox="0 0 60 70"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  data-part="ring"
                >
                  <rect
                    className={styles.ringTrack}
                    x="2"
                    y="2"
                    width="56"
                    height="66"
                    rx="12"
                  />
                  {ratio > 0 && (
                    <rect
                      className={styles.ringFill}
                      x="2"
                      y="2"
                      width="56"
                      height="66"
                      rx="12"
                      pathLength={100}
                      strokeDasharray={`${ratio * 100} 100`}
                    />
                  )}
                </svg>
              )}
            </li>
          );
        })}
      </ul>
      {paged && (
        <button
          type="button"
          className={styles.arrow}
          aria-label={t("fight.timeline.next")}
          aria-disabled={start >= maxOffset || undefined}
          onClick={() => setOffset(Math.min(maxOffset, start + 1))}
        >
          ›
        </button>
      )}
    </div>
  );
}

import type { TimelineRow } from "@dc/game-core";
import { type ReactElement, useRef, useState } from "react";

import { t } from "../../i18n";
import { isTouchPointer, useLongPress } from "../../longPress";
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
  /** «Ronda N» o «Colocación» a la izquierda de los retratos (maqueta v16b `.tl .rd`). */
  label?: string | null;
  /** Contadores de bonus (verde) y malus (rojo) por luchador. */
  buffCounts?: ReadonlyMap<number, { bonus: number; malus: number }>;
  /**
   * Retrato del luchador: una URL o varias por orden de preferencia (la cara del gfx y, si falla,
   * el artwork o el retrato del bestiario); `null` = iniciales sobre el color de equipo.
   */
  portrait?: (row: TimelineRow) => string | readonly string[] | null;
  /**
   * Clic en un elemento (sprint 50, H42; `TimelineItem.onRelease`): la app apunta el hechizo
   * elegido o centra la cámara y abre la ficha del luchador.
   */
  onSelect?: (id: number) => void;
  /** Ratón sobre un elemento o fuera (`null`): la app enseña la ficha del luchador. */
  onHover?: (id: number | null) => void;
  /**
   * Equipo de quien juega (`selectPlayedTeam`): el propio sale azul y el rival rojo; sin él
   * (espectador), por índice como el Flash.
   */
  ownTeam?: 0 | 1 | null;
}

/** Luchadores visibles a la vez; con más, flechas de desplazamiento. */
export const TIMELINE_PAGE = 12;

// Anillos en un viewBox de 100 (maqueta v16b `ring()`): vida de radio 46 y reloj del turno de 49.
const HP_R = 46;
const HP_LENGTH = 2 * Math.PI * HP_R;

function initials(name: string): string {
  const words = name.split(/\s+/).filter((w) => w !== "");
  return words
    .slice(0, 2)
    .map((w) => Array.from(w)[0] ?? "")
    .join("")
    .toUpperCase();
}

function Portrait({
  urls,
  row,
}: {
  urls: readonly string[];
  row: TimelineRow;
}): ReactElement {
  // Cada imagen que falla pasa a la siguiente; sin ninguna, las iniciales (sprint 53, E12).
  const [failed, setFailed] = useState<readonly string[]>([]);
  if (row.hidden) {
    return <span className={styles.unknown}>?</span>;
  }
  const url = urls.find((u) => !failed.includes(u)) ?? null;
  if (url === null) {
    return <span className={styles.initials}>{initials(row.name)}</span>;
  }
  return (
    <img
      className={styles.portrait}
      data-crop={
        row.kind === "player" && url.includes("/faces/") ? "face" : undefined
      }
      src={url}
      alt=""
      draggable={false}
      onError={() => setFailed((list) => [...list, url])}
    />
  );
}

function urlsOf(value: string | readonly string[] | null): readonly string[] {
  if (value === null) return [];
  return typeof value === "string" ? [value] : value;
}

/**
 * Línea de turnos (sprint 54, T7; maqueta v16b `.tl`): centrada arriba, «Ronda N» o «Colocación» y
 * un retrato redondo por luchador vivo en orden de turno, con el anillo de vida del color de su
 * lado (propio azul y rival rojo con `ownTeam`; si no, `TEAMS_COLOR_LIFE_BAR` por índice), el nombre
 * debajo y los bonus y malus en pastillas. El del turno, más grande (70), con brillo naranja y el
 * reloj del turno como arco; el jugado lleva un punto naranja. Con muchos luchadores, flechas.
 */
export function TurnTimeline({
  sessionId,
  rows,
  turnStartedAt,
  turnDurationMs,
  now = Date.now,
  label = null,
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
  // Sprint 55 (T2): con el dedo, la ficha del luchador sale al mantener pulsado su retrato.
  const heldId = useRef<number | null>(null);
  const hold = useLongPress((held) => onHover?.(held ? heldId.current : null));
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
      {label !== null && <span className={styles.round}>{label}</span>}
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
          const ariaLabel = row.hidden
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
                data-controllable={
                  (row.controllable && !row.isPlayed) || undefined
                }
                data-hidden={row.hidden || undefined}
                aria-current={row.current ? "step" : undefined}
                aria-label={ariaLabel}
                {...hold}
                onPointerDown={(e) => {
                  heldId.current = row.id;
                  hold.onPointerDown(e);
                }}
                onClick={() => onSelect?.(row.id)}
                onPointerEnter={(e) => {
                  if (!isTouchPointer(e.pointerType)) onHover?.(row.id);
                }}
                onPointerLeave={(e) => {
                  if (!isTouchPointer(e.pointerType)) onHover?.(null);
                }}
              >
                <span className={styles.pic}>
                  <svg
                    className={styles.hpRing}
                    viewBox="0 0 100 100"
                    aria-hidden="true"
                  >
                    <circle
                      className={styles.hpTrack}
                      cx="50"
                      cy="50"
                      r={HP_R}
                    />
                    {hpRatio > 0 && (
                      <circle
                        className={styles.hpFill}
                        cx="50"
                        cy="50"
                        r={HP_R}
                        strokeDasharray={`${HP_LENGTH * hpRatio} ${HP_LENGTH}`}
                      />
                    )}
                  </svg>
                  <span className={styles.face}>
                    <Portrait
                      urls={urlsOf(portrait?.(row) ?? null)}
                      row={row}
                    />
                  </span>
                  {row.current && (
                    <svg
                      className={styles.ring}
                      viewBox="0 0 100 100"
                      aria-hidden="true"
                      data-part="ring"
                    >
                      <circle
                        className={styles.ringTrack}
                        cx="50"
                        cy="50"
                        r="48"
                      />
                      {ratio > 0 && (
                        <circle
                          className={styles.ringFill}
                          cx="50"
                          cy="50"
                          r="48"
                          pathLength={100}
                          strokeDasharray={`${ratio * 100} 100`}
                        />
                      )}
                    </svg>
                  )}
                  {row.isPlayed && <span className={styles.played} />}
                </span>
                <span className={styles.name}>
                  {row.hidden ? "?" : row.name}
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
                          +{counts.bonus}
                        </i>
                      )}
                      {counts.malus > 0 && (
                        <i
                          className={styles.malus}
                          title={t("fight.timeline.malus", {
                            count: counts.malus,
                          })}
                        >
                          −{counts.malus}
                        </i>
                      )}
                    </span>
                  )}
              </button>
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

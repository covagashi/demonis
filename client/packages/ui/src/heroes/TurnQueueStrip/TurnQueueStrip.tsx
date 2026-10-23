import type { HeroesSnapshot, HeroSessionView, SessionId } from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { t } from "../../i18n";
import styles from "./TurnQueueStrip.module.css";

export interface TurnQueueStripProps {
  /** `useHeroes()`: `queue`, `servingId`, `locked` y las filas. */
  snapshot: HeroesSnapshot;
  /** Icono de clase; sin él o si falla, la inicial. */
  portraitUrl?: (session: HeroSessionView) => string | null;
  /** Clic en un retrato: `manager.select(id)`. */
  onSelect: (id: SessionId) => void;
}

const inFight = (s: HeroSessionView): boolean =>
  s.fight && s.status !== "disconnected";

/**
 * Orden de la franja: la cola de turnos del gestor (`queue`) y, detrás, los demás héroes del
 * equipo que están en pelea, en orden de hueco.
 */
export function turnQueueOrder(
  snapshot: HeroesSnapshot,
): readonly HeroSessionView[] {
  const byId = new Map(snapshot.sessions.map((s) => [s.id, s] as const));
  const out: HeroSessionView[] = [];
  const seen = new Set<SessionId>();
  for (const id of snapshot.queue) {
    const row = byId.get(id);
    if (row === undefined || seen.has(id) || row.status === "disconnected") {
      continue;
    }
    seen.add(id);
    out.push(row);
  }
  for (const row of snapshot.sessions) {
    if (!seen.has(row.id) && inFight(row)) out.push(row);
  }
  return out;
}

function name(row: HeroSessionView): string {
  return row.character?.name ?? row.label;
}

function Portrait({ url, label }: { url: string | null; label: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (url !== null && failed !== url) {
    return (
      <img
        src={url}
        alt=""
        className={styles.image}
        draggable={false}
        onError={() => setFailed(url)}
      />
    );
  }
  return (
    <span className={styles.initial} aria-hidden="true">
      {label.slice(0, 1).toUpperCase()}
    </span>
  );
}

function LockIcon(): ReactElement {
  return (
    <svg viewBox="0 0 16 16" className={styles.lock} aria-hidden="true">
      <rect x="3" y="7" width="10" height="7" rx="1.5" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  );
}

/**
 * Cola de turnos del equipo (sprint 20, T11 paso 4): franja de 32 de alto arriba del mundo
 * durante una pelea con al menos un héroe del equipo. Retratos de 28 en orden de `queue`; el que
 * juega (`servingId`) con borde 3 en `--c-accent` y «Juega: <nombre>», los demás al 70 %; candado
 * si la vista está bloqueada. Fuera de pelea no pinta nada.
 */
export function TurnQueueStrip({
  snapshot,
  portraitUrl,
  onSelect,
}: TurnQueueStripProps): ReactElement | null {
  if (!snapshot.enabled || !snapshot.sessions.some(inFight)) return null;
  const rows = turnQueueOrder(snapshot);
  const serving = rows.find((r) => r.id === snapshot.servingId) ?? null;
  return (
    <section
      className={styles.strip}
      aria-label={t("heroes.turnQueue.label")}
      data-heroes-turn-queue=""
    >
      <ol className={styles.list}>
        {rows.map((row) => {
          const label = name(row);
          const isServing = row.id === serving?.id;
          return (
            <li key={row.id}>
              <button
                type="button"
                className={styles.portrait}
                data-session={row.id}
                data-serving={isServing || undefined}
                aria-current={isServing || undefined}
                aria-label={t("heroes.turnQueue.portrait", { name: label })}
                title={label}
                onClick={() => onSelect(row.id)}
              >
                <Portrait url={portraitUrl?.(row) ?? null} label={label} />
              </button>
            </li>
          );
        })}
      </ol>
      {serving !== null && (
        <span className={styles.serving}>
          {t("heroes.turnQueue.serving", { name: name(serving) })}
        </span>
      )}
      {snapshot.locked && (
        <span className={styles.locked} title={t("heroes.turnQueue.locked")}>
          <LockIcon />
          <span className={styles.hidden}>{t("heroes.turnQueue.locked")}</span>
        </span>
      )}
    </section>
  );
}

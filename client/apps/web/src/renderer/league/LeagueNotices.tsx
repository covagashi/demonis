import type { LeagueNotice, SessionState } from "@dc/game-core";
import { Button, formatChange, t, useActiveSession } from "@dc/ui";
import { type ReactElement, useEffect, useRef, useState } from "react";

import styles from "./LeagueNotices.module.css";

const selectState = (s: SessionState | null): SessionState | null => s;

/** Cuánto se queda cada tostada en pantalla. */
export const LEAGUE_NOTICE_MS = 8000;
/** Tostadas a la vez; las más viejas se esconden antes. */
const LEAGUE_NOTICES_VISIBLE = 3;

/** Texto de un aviso de la liga (sprints 44 y 45). */
function leagueNoticeText(n: LeagueNotice): string {
  switch (n.kind) {
    case "match":
      return n.mode === "ghost"
        ? t("league.notice.matchGhost", { name: n.name })
        : t("league.notice.matchLive", { name: n.name });
    case "result":
      return n.won
        ? t("league.notice.win", { change: formatChange(n.change) })
        : t("league.notice.loss", { change: formatChange(n.change) });
    case "defense":
      return n.won
        ? t("league.notice.defenseWon", {
            attacker: n.attacker,
            change: formatChange(n.change),
          })
        : t("league.notice.defenseLost", {
            attacker: n.attacker,
            change: formatChange(n.change),
          });
    case "missed":
      return t("league.notice.missed", {
        count: n.count,
        wins: n.wins,
        losses: n.losses,
        change: formatChange(n.change),
      });
    case "reject":
      return t(`league.reject.${n.code}`);
  }
}

function Stack({
  notices,
  lastId,
}: {
  notices: readonly LeagueNotice[];
  lastId: number;
}): ReactElement | null {
  const [hidden, setHidden] = useState<ReadonlySet<number>>(new Set());
  const scheduled = useRef(new Set<number>());
  const lastSeen = useRef(0);

  // `char.selected` reinicia la numeración: lo ya cerrado deja de valer.
  useEffect(() => {
    if (lastId < lastSeen.current) {
      scheduled.current.clear();
      setHidden(new Set());
    }
    lastSeen.current = lastId;
  }, [lastId]);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (const n of notices) {
      if (scheduled.current.has(n.id)) continue;
      scheduled.current.add(n.id);
      timers.push(
        setTimeout(
          () => setHidden((h) => new Set([...h, n.id])),
          LEAGUE_NOTICE_MS,
        ),
      );
    }
    // Los temporizadores siguen vivos entre renders: solo se limpian al desmontar.
    return undefined;
  }, [notices]);

  const visible = notices
    .filter((n) => !hidden.has(n.id))
    .slice(-LEAGUE_NOTICES_VISIBLE);
  if (visible.length === 0) return null;
  return (
    <div className={styles.stack} role="status" data-notice="league">
      {visible.map((n) => (
        <div
          key={n.id}
          className={styles.toast}
          data-kind={n.kind}
          data-id={n.id}
        >
          <p className={styles.text}>{leagueNoticeText(n)}</p>
          <Button
            variant="primary"
            size="s"
            onClick={() => setHidden((h) => new Set([...h, n.id]))}
          >
            {t("league.notice.dismiss")}
          </Button>
        </div>
      ))}
    </div>
  );
}

/**
 * Tostadas del Kolizeum (sprints 44 y 45): rival encontrado (`YKZ|M`), resultado (`YKZ|E`),
 * defensa de mi fantasma (`YKZ|D`), resumen de las defensas de la ausencia (`YKZ|L`) y rechazos
 * (`YKZ|X`). Cada una se cierra sola a los 8 s o con «Vale».
 */
export function LeagueNotices(): ReactElement | null {
  const state = useActiveSession(selectState);
  if (state === null) return null;
  const league = state.demonis.league;
  return (
    <Stack
      key={state.sessionId}
      notices={league.notices}
      lastId={league.lastNoticeId}
    />
  );
}

/**
 * Reenvío de los tickets `YHQ` de la principal a las secundarias (sprint 20, T10;
 * `feature/heroes/HeroQuestSync.java`, `Demonis/03-retro/heroes/quest-sync.cjs`). Firma
 * congelada por T1 (`docs/heroes.md` §11). Un ticket se reenvía una sola vez por sesión.
 *
 * Solo cuenta lo que llega a la principal (conectada, fuera de pelea y con el personaje que
 * indica el ticket). Cada secundaria conectada, con personaje y fuera de pelea recibe
 * `heroQuestReplay`; el servidor decide si lo acepta (`HeroQuestSync.java:63-88`). Los tickets
 * que la principal ya tenía al engancharse no son nuevos y no se reenvían.
 */

import type { Session } from "../session/createSession";
import type { SessionId } from "../transport";
import {
  HEROES_LIMITS,
  type HeroSessionView,
  type QuestSync,
  type QuestSyncNotice,
  type QuestSyncOptions,
  type QuestSyncSnapshot,
} from "./types";

/** Tickets ya tratados que se recuerdan (el servidor los caduca a los 30 s). */
const SEEN_LIMIT = 64;

export function createQuestSync(options: QuestSyncOptions): QuestSync {
  const { manager, sessions } = options;
  const listeners = new Set<(snapshot: QuestSyncSnapshot) => void>();
  let snap: QuestSyncSnapshot = { notices: [] };
  let closed = false;

  /** Tickets tratados (reenviados o descartados), con las sesiones a las que se mandó. */
  const handled = new Map<string, Set<SessionId>>();
  let bound: { id: SessionId; session: Session; off: () => void } | null = null;

  const fighting = (row: HeroSessionView, session: Session): boolean =>
    row.fight || session.getState().fight !== null;

  function emit(): void {
    for (const cb of [...listeners]) cb(snap);
  }

  function remember(ticket: string, sent: Set<SessionId>): void {
    handled.set(ticket, sent);
    if (handled.size > SEEN_LIMIT) {
      const oldest = handled.keys().next();
      if (!oldest.done) handled.delete(oldest.value);
    }
  }

  function onPrimaryState(): void {
    if (closed || bound === null) return;
    const { session } = bound;
    for (const ticket of session.getState().demonis.heroTeam.questTickets) {
      if (handled.has(ticket.ticket)) continue;
      // Se marca antes de decidir: un ticket se reenvía una sola vez.
      const sent = new Set<SessionId>();
      remember(ticket.ticket, sent);

      const rows = manager.snapshot().sessions;
      const primary = rows.find((row) => row.primary);
      if (
        primary === undefined ||
        primary.status !== "connected" ||
        primary.character === null ||
        primary.character.id !== ticket.characterId ||
        fighting(primary, session)
      ) {
        continue;
      }
      for (const row of rows) {
        if (row.primary || row.status !== "connected") continue;
        if (row.character === null) continue;
        const other = sessions.get(row.id);
        if (other === undefined || fighting(row, other)) continue;
        const result = other.do({
          type: "heroQuestReplay",
          characterId: ticket.characterId,
          ticket: ticket.ticket,
        });
        if (result.ok) sent.add(row.id);
      }
      if (sent.size > 0) {
        const notice: QuestSyncNotice = {
          kind: "quest-sync",
          text: `Misión sincronizada en ${sent.size} ${sent.size === 1 ? "héroe" : "héroes"}`,
          ticket: ticket.ticket,
          count: sent.size,
          at: ticket.at,
        };
        snap = {
          notices: [...snap.notices, notice].slice(-HEROES_LIMITS.notices),
        };
        emit();
      }
    }
  }

  /** Engancha la sesión principal vigente; los tickets que ya tenía se dan por tratados. */
  function bind(): void {
    if (closed) return;
    const primary = manager.snapshot().sessions.find((row) => row.primary);
    const session =
      primary === undefined ? undefined : sessions.get(primary.id);
    if (primary === undefined || session === undefined) {
      bound?.off();
      bound = null;
      return;
    }
    if (bound !== null && bound.session === session) return;
    bound?.off();
    for (const ticket of session.getState().demonis.heroTeam.questTickets) {
      remember(ticket.ticket, new Set());
    }
    bound = {
      id: primary.id,
      session,
      off: session.subscribe(onPrimaryState),
    };
  }

  const offManager = manager.on("change", bind);
  bind();

  return {
    snapshot: () => snap,
    on(_event, cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    close() {
      if (closed) return;
      closed = true;
      offManager();
      bound?.off();
      bound = null;
      listeners.clear();
    },
  };
}

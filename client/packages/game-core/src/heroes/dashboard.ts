/**
 * Foto `read` del equipo por sesión (sprint 20, T3). Firma congelada por T1
 * (`docs/heroes.md` §11). Descarta fotos de otra identidad `epoch:characterId` (I10) y es la
 * fuente del maestro confirmado (I12).
 */

import type { TimerHandle } from "../clock";
import { HERO_TEAM_LIMITS, type HeroTeamSnapshot } from "../state/heroTeam";
import type { SessionId } from "../transport";
import type {
  HeroEvent,
  HeroSessionView,
  TeamDashboard,
  TeamDashboardEntry,
  TeamDashboardOptions,
  TeamDashboardSnapshot,
} from "./types";

/** `"<epoch>:<characterId>"` de la fila, o `null` si no está conectada con personaje. */
function identityOf(row: HeroSessionView | undefined): string | null {
  if (
    row === undefined ||
    row.status !== "connected" ||
    row.character === null
  ) {
    return null;
  }
  return `${row.epoch}:${row.character.id}`;
}

export function createTeamDashboard(
  options: TeamDashboardOptions,
): TeamDashboard {
  const { manager, clients, clock } = options;
  const entries = new Map<SessionId, TeamDashboardEntry>();
  const inflight = new Map<string, Promise<HeroTeamSnapshot | null>>();
  const listeners = new Set<(snapshot: TeamDashboardSnapshot) => void>();
  let panelOpen = false;
  let refreshTimer: TimerHandle | null = null;
  let closed = false;
  let current: TeamDashboardSnapshot = { panelOpen, entries: new Map() };

  function rowOf(id: SessionId): HeroSessionView | undefined {
    return manager.snapshot().sessions.find((row) => row.id === id);
  }

  function publish(): void {
    const order = manager.snapshot().sessions.map((row) => row.id);
    const ordered = new Map<SessionId, TeamDashboardEntry>();
    for (const id of order) {
      const entry = entries.get(id);
      if (entry !== undefined) ordered.set(id, entry);
    }
    current = { panelOpen, entries: ordered };
    for (const listener of [...listeners]) listener(current);
  }

  function store(entry: TeamDashboardEntry): void {
    entries.set(entry.sessionId, entry);
    publish();
  }

  /** Quita las filas cuya identidad ya no es la de la conexión actual (I10). */
  function dropStale(): void {
    let changed = false;
    for (const [id, entry] of entries) {
      if (identityOf(rowOf(id)) !== entry.identity) {
        entries.delete(id);
        changed = true;
      }
    }
    if (changed) publish();
  }

  const offManager = manager.on("change", () => {
    if (!closed) dropStale();
  });

  function read(
    sessionId: SessionId,
    force = false,
  ): Promise<HeroTeamSnapshot | null> {
    const identity = identityOf(rowOf(sessionId));
    const client = clients.get(sessionId);
    if (identity === null || client === undefined) {
      if (entries.delete(sessionId)) publish();
      return Promise.resolve(null);
    }
    const key = `${sessionId}|${identity}`;
    const running = inflight.get(key);
    if (running !== undefined && !force) return running;

    const previous = entries.get(sessionId);
    store({
      sessionId,
      identity,
      snapshot: previous?.identity === identity ? previous.snapshot : null,
      at: previous?.identity === identity ? previous.at : null,
      error: previous?.identity === identity ? previous.error : null,
      loading: true,
    });

    const run = client.request("read").then((reply) => {
      if (inflight.get(key) === run) inflight.delete(key);
      if (closed || identityOf(rowOf(sessionId)) !== identity) return null;
      const now = entries.get(sessionId);
      const base = now?.identity === identity ? now : undefined;
      if (reply.snapshot !== null) {
        // Una lectura anterior que llega tarde no pisa a una más nueva.
        const known = base?.snapshot ?? null;
        if (known !== null && known.observedAt > reply.snapshot.observedAt) {
          store({ ...(base as TeamDashboardEntry), loading: false });
          return known;
        }
        store({
          sessionId,
          identity,
          snapshot: reply.snapshot,
          at: clock.now(),
          error: null,
          loading: false,
        });
        return reply.snapshot;
      }
      store({
        sessionId,
        identity,
        snapshot: base?.snapshot ?? null,
        at: base?.at ?? null,
        error: reply.message ?? reply.error ?? "Lectura sin respuesta",
        loading: false,
      });
      return null;
    });
    inflight.set(key, run);
    return run;
  }

  function readAllConnected(force: boolean): void {
    for (const row of manager.snapshot().sessions) {
      if (identityOf(row) !== null) void read(row.id, force);
    }
  }

  function scheduleRefresh(): void {
    if (refreshTimer !== null) clock.clearTimeout(refreshTimer);
    refreshTimer = clock.setTimeout(() => {
      refreshTimer = null;
      if (closed || !panelOpen) return;
      readAllConnected(true);
      scheduleRefresh();
    }, HERO_TEAM_LIMITS.dashboardRefreshMs);
  }

  function get(sessionId: SessionId): TeamDashboardEntry | null {
    const entry = entries.get(sessionId);
    if (entry === undefined) return null;
    return identityOf(rowOf(sessionId)) === entry.identity ? entry : null;
  }

  return {
    read,
    get,
    relation(sessionId): string {
      return String(get(sessionId)?.snapshot?.master ?? "");
    },
    notify(sessionId: SessionId, event: HeroEvent): void {
      if (closed) return;
      if (event.type === "world" || event.type === "fight-end") {
        void read(sessionId, true);
      }
    },
    invalidate(): void {
      if (!closed) readAllConnected(true);
    },
    setPanelOpen(open: boolean): void {
      if (closed || open === panelOpen) return;
      panelOpen = open;
      if (open) {
        readAllConnected(false);
        scheduleRefresh();
      } else if (refreshTimer !== null) {
        clock.clearTimeout(refreshTimer);
        refreshTimer = null;
      }
      publish();
    },
    snapshot: () => current,
    on(_event, cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    close(): void {
      if (closed) return;
      closed = true;
      offManager();
      if (refreshTimer !== null) clock.clearTimeout(refreshTimer);
      refreshTimer = null;
      listeners.clear();
    },
  };
}

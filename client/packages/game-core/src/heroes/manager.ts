/**
 * `HeroesManager` (sprint 19, T2): reglas exactas de D §2.3 (tabla «Reglas exactas de
 * `HeroesManager`» del sprint). Firma congelada por T1 (`docs/heroes.md`).
 *
 * Reescritura en TypeScript propio de `HeroesSessions` (`Demonis/03-retro/heroes/
 * session-manager.cjs`): el adaptador Flash lo sustituyen un `opener` y un `closer` inyectados, el
 * id de fila es el `SessionId` de hueco (`h1` a `h8`) y el reloj de los avisos es el `Clock`
 * inyectado (C4). El gestor nunca envía paquetes ni ve credenciales (I1).
 */

import {
  CHARACTER_ID_RE,
  type ConnectOptions,
  HERO_EVENT_TYPES,
  HERO_NOTICE_TEXTS,
  HERO_PROFILE_KEYS,
  HERO_SESSION_IDS,
  HEROES_LIMITS,
  type HeroCharacter,
  type HeroEvent,
  type HeroesManager,
  type HeroesManagerEvents,
  type HeroesManagerOptions,
  type HeroesSnapshot,
  type HeroNotice,
  type HeroNoticeKind,
  type HeroSessionView,
  type HeroState,
  type HeroStatus,
  type HeroTurn,
  PRIMARY_SESSION_ID,
  type SessionId,
} from "./types";

/** Fila mutable interna; el `snapshot()` la copia a `HeroRow`. */
interface MutableRow {
  id: SessionId;
  profileKey: string;
  label: string;
  primary: boolean;
  attached: boolean;
  epoch: number;
  sequence: number;
  status: HeroStatus;
  character: HeroCharacter | null;
  fight: boolean;
  turn: HeroTurn | null;
  lastError: string | null;
}

const clean = (value: unknown, max: number): string =>
  typeof value === "string" ? value.slice(0, max) : "";

const cleanInt = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) ? value : null;

const cleanPrestige = (value: unknown): number | null =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= 0 &&
  value <= HEROES_LIMITS.prestigeMax
    ? value
    : null;

export function createHeroesManager(
  options: HeroesManagerOptions,
): HeroesManager {
  const limit = options.limit ?? HEROES_LIMITS.defaultSessions;
  if (!Number.isInteger(limit) || limit < 1 || limit > HEROES_LIMITS.sessions) {
    throw new Error(`Invalid session limit: ${String(limit)}`);
  }
  const { opener, closer, clock } = options;

  const rows = new Map<SessionId, MutableRow>();
  let queue: SessionId[] = [];
  let enabled = false;
  let autoSwitch = true;
  let locked = false;
  let activeId: SessionId | null = null;
  let lastConsultedId: SessionId | null = null;
  let servingId: SessionId | null = null;
  let returnPrimaryPending = false;
  let closing = false;
  let closed = false;
  let notices: HeroNotice[] = [];

  const listeners: {
    [K in keyof HeroesManagerEvents]: Set<HeroesManagerEvents[K]>;
  } = { change: new Set(), notice: new Set(), prestige: new Set() };

  let cached: HeroesSnapshot | null = null;

  const orderedRows = (): MutableRow[] => {
    const list: MutableRow[] = [];
    for (const id of HERO_SESSION_IDS) {
      const found = rows.get(id);
      if (found) list.push(found);
    }
    return list;
  };

  const stateOf = (r: MutableRow): HeroState => {
    if (r.status === "disconnected") return "disconnected";
    if (r.turn) return servingId === r.id ? "turnActive" : "turnWaiting";
    if (r.fight) return "fight";
    if (r.status === "connecting") return "waiting";
    return "world";
  };

  const buildSnapshot = (): HeroesSnapshot => {
    const sessions: HeroSessionView[] = orderedRows().map((r) =>
      Object.freeze({
        id: r.id,
        profileKey: r.profileKey,
        label: r.label,
        primary: r.primary,
        attached: r.attached,
        epoch: r.epoch,
        sequence: r.sequence,
        status: r.status,
        character: r.character ? Object.freeze({ ...r.character }) : null,
        fight: r.fight,
        turn: r.turn ? Object.freeze({ ...r.turn }) : null,
        lastError: r.lastError,
        state: stateOf(r),
      }),
    );
    return Object.freeze({
      enabled,
      autoSwitch,
      locked,
      activeId,
      lastConsultedId,
      servingId,
      limit,
      queue: Object.freeze([...queue]),
      notices: Object.freeze([...notices]),
      sessions: Object.freeze(sessions),
    });
  };

  const snapshot = (): HeroesSnapshot => {
    if (!cached) cached = buildSnapshot();
    return cached;
  };

  const emit = <K extends keyof HeroesManagerEvents>(
    event: K,
    ...args: Parameters<HeroesManagerEvents[K]>
  ): void => {
    for (const cb of [...listeners[event]]) {
      (cb as (...a: Parameters<HeroesManagerEvents[K]>) => void)(...args);
    }
  };

  const changed = (): void => {
    cached = null;
    emit("change", snapshot());
  };

  const notify = (
    r: MutableRow,
    kind: HeroNoticeKind,
    name: string,
    detail?: string,
  ): void => {
    const base = HERO_NOTICE_TEXTS[kind];
    const notice: HeroNotice = Object.freeze({
      kind,
      sessionId: r.id,
      name,
      text: kind === "turn-active" ? `${base}: ${name}` : base,
      at: clock.now(),
      ...(detail !== undefined ? { detail } : {}),
    });
    notices = [...notices, notice].slice(-HEROES_LIMITS.notices);
    cached = null;
    emit("notice", notice);
  };

  const displayName = (r: MutableRow): string => r.character?.name || r.label;

  const requireRow = (id: SessionId): MutableRow => {
    const found = rows.get(id);
    if (!found || closed) throw new Error("Unknown or closed session");
    return found;
  };

  const clearTurn = (id: SessionId): void => {
    const r = rows.get(id);
    if (r) r.turn = null;
    queue = queue.filter((item) => item !== id);
    if (servingId === id) servingId = null;
  };

  const select = (id: SessionId): void => {
    const r = requireRow(id);
    if (!r.attached || r.status === "disconnected") {
      throw new Error("Session not available");
    }
    if (activeId !== id) lastConsultedId = activeId;
    activeId = id;
    if (r.turn) servingId = id;
    changed();
  };

  const dispatch = (): void => {
    // Espera a que acaben todos los combates vivos; un bloqueo temporal aplaza la vuelta.
    if (
      returnPrimaryPending &&
      !locked &&
      !orderedRows().some((r) => r.fight && r.status !== "disconnected")
    ) {
      returnPrimaryPending = false;
      const primary = orderedRows().find(
        (r) => r.primary && r.attached && r.status === "connected",
      );
      if (primary) select(primary.id);
    }
    if (!enabled || !autoSwitch || locked || servingId) return;
    const next = queue.find((id) => {
      const r = rows.get(id);
      return r !== undefined && r.attached && r.status !== "disconnected";
    });
    if (next) select(next);
  };

  const closeLink = (id: SessionId, epoch: number): void => {
    try {
      void closer(id, epoch).catch(() => {
        /* El anfitrión se encarga de la liberación final (I4). */
      });
    } catch {
      /* Un closer que lanza síncrono tampoco debe romper el gestor. */
    }
  };

  const closeLinkAwaited = async (
    id: SessionId,
    epoch: number,
  ): Promise<void> => {
    try {
      await closer(id, epoch);
    } catch {
      /* Ignorado: el closer no debe rechazar. */
    }
  };

  const disconnectRow = (id: SessionId): void => {
    const r = requireRow(id);
    const wasAttached = r.attached;
    const closedEpoch = r.epoch;
    r.epoch += 1;
    r.attached = false;
    r.status = "disconnected";
    r.character = null;
    r.fight = false;
    if (lastConsultedId === id) lastConsultedId = null;
    clearTurn(id);
    if (activeId === id) activeId = null;
    dispatch();
    if (!activeId && !closing) {
      const other = orderedRows().find(
        (o) => o.attached && o.status !== "disconnected",
      );
      if (other) select(other.id);
    }
    changed();
    if (wasAttached) closeLink(id, closedEpoch);
  };

  const applyEvent = (r: MutableRow, event: HeroEvent): boolean => {
    switch (event.type) {
      case "prestige": {
        const value: unknown = event.prestige;
        if (
          !r.character ||
          String(event.characterId) !== r.character.id ||
          cleanPrestige(value) === null
        ) {
          return false;
        }
        const prestige = value as number;
        if (r.character.prestige !== prestige) {
          r.character = { ...r.character, prestige };
          emit("prestige", {
            sessionId: r.id,
            characterId: r.character.id,
            prestige,
          });
          // Solo presentación: sin dispatch, pero la foto cambia.
          changed();
        }
        return true;
      }
      case "character":
        r.character = {
          id: clean(event.characterId, HEROES_LIMITS.characterId),
          name: clean(event.name, HEROES_LIMITS.characterName),
          classId: cleanInt(event.classId),
          level: cleanInt(event.level),
          prestige: cleanPrestige(event.prestige),
          portraitId: cleanInt(event.portraitId),
          map: clean(event.map, HEROES_LIMITS.map),
        };
        r.status = "connected";
        return true;
      case "world":
        r.status = "connected";
        if (r.character) {
          r.character = {
            ...r.character,
            map: clean(event.map, HEROES_LIMITS.map),
          };
        }
        return true;
      case "fight-start":
        r.fight = true;
        notify(r, "fight-start", displayName(r));
        return true;
      case "fight-end":
        r.fight = false;
        clearTurn(r.id);
        returnPrimaryPending = true;
        notify(r, "fight-end", displayName(r));
        return true;
      case "turn-start":
        clearTurn(r.id);
        r.fight = true;
        if (
          event.controllable === true &&
          typeof event.actorId === "string" &&
          event.actorId.length <= HEROES_LIMITS.actorId
        ) {
          r.turn = { actorId: event.actorId, sequence: event.sequence };
          queue.push(r.id);
          notify(r, "turn-active", displayName(r));
        }
        return true;
      case "turn-end":
        if (r.turn && r.turn.actorId === event.actorId) clearTurn(r.id);
        return true;
      case "disconnect": {
        const name = displayName(r);
        if (lastConsultedId === r.id) lastConsultedId = null;
        r.status = "disconnected";
        r.character = null;
        r.fight = false;
        clearTurn(r.id);
        notify(r, "disconnected", name);
        return true;
      }
    }
  };

  const connect = (id: SessionId, opts?: ConnectOptions): Promise<void> => {
    const r = requireRow(id);
    if (!enabled && !r.primary) throw new Error("Heroes mode disabled");
    if (r.status !== "disconnected") throw new Error("Session already running");
    const expected =
      opts?.expectedCharacter !== undefined &&
      CHARACTER_ID_RE.test(String(opts.expectedCharacter))
        ? String(opts.expectedCharacter)
        : null;
    const resume = opts?.resume === true;
    const background = opts?.background === true;

    const wasAttached = r.attached;
    r.status = "connecting";
    r.sequence = 0;
    r.epoch += 1;
    r.attached = false;
    r.lastError = null;
    const epoch = r.epoch;
    changed();

    const isStale = (): boolean =>
      closed || rows.get(id) !== r || r.epoch !== epoch;

    return (async () => {
      let opened = false;
      try {
        if (wasAttached) await closeLinkAwaited(id, epoch - 1);
        if (isStale()) return;
        await opener({
          id,
          epoch,
          profileKey: r.profileKey,
          resume,
          expectedCharacter: expected,
        });
        opened = true;
        if (isStale()) {
          await closeLinkAwaited(id, epoch);
          return;
        }
        r.attached = true;
        // Una sesión que ya se cayó mientras el opener esperaba queda enlazada pero no se elige.
        if (!background && r.status !== "disconnected") select(id);
        else changed();
      } catch (error) {
        if (opened || isStale()) return;
        r.status = "disconnected";
        r.attached = false;
        r.epoch += 1;
        r.lastError =
          error instanceof Error && error.message
            ? error.message
            : String(error);
        notify(r, "connection-error", displayName(r), r.lastError);
        changed();
      }
    })();
  };

  const manager: HeroesManager = {
    get enabled() {
      return enabled;
    },
    get limit() {
      return limit;
    },

    attachPrimary(label = "Sesión principal") {
      if (rows.size > 0 || closed) {
        throw new Error("Primary already attached or closed");
      }
      rows.set(PRIMARY_SESSION_ID, {
        id: PRIMARY_SESSION_ID,
        profileKey: HERO_PROFILE_KEYS[PRIMARY_SESSION_ID] as string,
        label: clean(label, HEROES_LIMITS.label),
        primary: true,
        attached: true,
        epoch: 1,
        sequence: 0,
        status: "connecting",
        character: null,
        fight: false,
        turn: null,
        lastError: null,
      });
      activeId = PRIMARY_SESSION_ID;
      changed();
      return PRIMARY_SESSION_ID;
    },

    enable() {
      if (closed) throw new Error("Manager closed");
      enabled = true;
      changed();
    },

    add(label) {
      if (!enabled || closed) throw new Error("Heroes mode disabled");
      if (rows.size >= limit) throw new Error("Session limit reached");
      const id = HERO_SESSION_IDS.find((candidate) => !rows.has(candidate));
      if (!id) throw new Error("No free session slot");
      rows.set(id, {
        id,
        profileKey: HERO_PROFILE_KEYS[id] as string,
        label: clean(label, HEROES_LIMITS.label),
        primary: false,
        attached: false,
        epoch: 0,
        sequence: 0,
        status: "disconnected",
        character: null,
        fight: false,
        turn: null,
        lastError: null,
      });
      changed();
      return id; // Añadir una cuenta NUNCA abre una conexión.
    },

    connect,

    select,

    setAutoSwitch(value) {
      autoSwitch = Boolean(value);
      dispatch();
      changed();
    },

    setLocked(value) {
      locked = Boolean(value);
      dispatch();
      changed();
    },

    receive(id, epoch, event) {
      const r = rows.get(id);
      if (closed || !r || r.epoch !== epoch) return false;
      const raw = event as HeroEvent | null | undefined;
      // Una fila caída solo revive con `character` (el login nativo puede repetirse en el mismo
      // enlace); un `disconnect` de la acción cambia el epoch y quita el enlace.
      if (
        r.status === "disconnected" &&
        (!r.attached || !raw || raw.type !== "character")
      ) {
        return false;
      }
      if (
        !raw ||
        !Number.isSafeInteger(raw.sequence) ||
        raw.sequence <= r.sequence
      ) {
        return false;
      }
      if (!(HERO_EVENT_TYPES as readonly string[]).includes(raw.type)) {
        return false;
      }
      r.sequence = raw.sequence;
      if (!applyEvent(r, raw)) {
        cached = null;
        return false;
      }
      if (raw.type === "prestige") return true;
      dispatch();
      changed();
      return true;
    },

    disconnect(id) {
      disconnectRow(id);
    },

    remove(id) {
      if (requireRow(id).primary) {
        throw new Error("Cannot remove primary session");
      }
      disconnectRow(id);
      rows.delete(id);
      changed();
    },

    disable() {
      enabled = false;
      locked = false;
      for (const r of orderedRows()) {
        if (!r.primary) disconnectRow(r.id);
      }
      changed();
    },

    close() {
      if (closed) return;
      enabled = false;
      closing = true;
      for (const r of orderedRows()) disconnectRow(r.id);
      closed = true;
      rows.clear();
      queue = [];
      activeId = null;
      lastConsultedId = null;
      servingId = null;
      returnPrimaryPending = false;
      changed();
      for (const set of Object.values(listeners)) set.clear();
    },

    snapshot,

    on(event, cb) {
      const set = listeners[event] as Set<typeof cb>;
      set.add(cb);
      return () => {
        set.delete(cb);
      };
    },
  };

  return manager;
}

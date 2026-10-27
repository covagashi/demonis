/**
 * Núcleo de `HeroesHost` sin React (sprint 19, T7; `docs/heroes.md` §2 y §9): une el registro de
 * sesiones del renderer con `HeroesManager` y `HeroLauncher`.
 *
 * - Implementa `HeroSessionPort` sobre el registro: el lanzador crea `h2`…`h8` con `create(id,
 *   epoch)` y el registro las conoce desde ese momento (todas procesan paquetes).
 * - Suscribe cada sesión con el `epoch` de su conexión y pasa `deriveHeroEvents(prev, next, seq)` a
 *   `manager.receive(id, epoch, ev)` (I2). Es lo único que mueve las filas a `connected`.
 * - La sesión `h1` es la que ya creó `main.tsx` para el flujo del sprint 15: se enlaza con
 *   `attachPrimary()` (`epoch` 1) sin abrir nada; el usuario hace el login a mano como siempre.
 * - Cuando cambia `activeId` del gestor, pone esa sesión como activa en el registro (una sola
 *   notificación: `WorldHost` llama a `showSession` una vez, I3; el shell y el HUD leen la activa) y
 *   da el foco al mundo. Las sesiones en segundo plano no notifican al registro, así que sus
 *   cambios nunca llegan al mundo (I5).
 * - Sprint 20 (`docs/heroes.md` §9.5 y §11): con el modo Héroes activo crea los orquestadores del
 *   equipo (`HeroTeamRuntime`) y un `TeamClient` por conexión (sesión y `epoch`); los cierra al
 *   desactivar el modo o con `dispose`. Con el modo apagado no existe ninguno, así que no sale
 *   ningún `YHT`.
 */

import {
  type Clock,
  createHeroesManager,
  createHeroLauncher,
  createInitialState,
  createInventoryTransfer,
  createQuestSync,
  createTeamClient,
  createTeamDashboard,
  createTeamPlanner,
  createTeamPreparation,
  createWorldFollow,
  DEFAULT_HEROES_PREFERENCES,
  deriveHeroEvents,
  deriveHeroFightEvents,
  EMPTY_HEROES_ROSTER,
  type HeroesManager,
  type HeroesPreferences,
  type HeroesRoster,
  type HeroLauncher,
  type HeroSecretsSource,
  type HeroSessionLookup,
  type HeroSessionPort,
  type InventoryTransfer,
  type Language,
  PRIMARY_SESSION_ID,
  type QuestSync,
  type Session,
  type SessionId,
  type SessionState,
  type TeamClient,
  type TeamClientSource,
  type TeamDashboard,
  type TeamPlanner,
  type TeamPreparation,
  type WorldFollow,
} from "@dc/game-core";

import type { SessionRegistry } from "../session/registry";

/** Marca de `heroesEnable` en `SessionState.demonis` (`HEROES_ENABLED_FLAG` de `intents/heroes.ts`). */
const HEROES_ENABLED_FLAG = "heroesEnabled";

export interface HeroesControllerDeps {
  /** Registro de sesiones del renderer; ya contiene `h1`. */
  readonly registry: SessionRegistry;
  /** Sesión nueva en `idle` para un héroe (mismo transporte, lang y reloj que `h1`). */
  readonly createSession: (id: SessionId) => Session;
  /** `window.dc.secrets` (o un sustituto en pruebas). */
  readonly secrets: HeroSecretsSource;
  readonly clock: Clock;
  /** Foco al canvas tras un cambio de héroe (`focusWorld`, T6). */
  readonly focusWorld?: () => void;
  /** Uuid de las peticiones `YHT` y de los planes; por defecto `crypto.randomUUID()`. */
  readonly uuid?: () => string;
  /** Idioma del login de los héroes (`general.language`); por defecto `es`. */
  readonly language?: () => Language;
}

/**
 * Orquestadores del equipo (sprint 20, `docs/heroes.md` §11), vivos solo con el modo Héroes
 * activo. Ninguno tiene socket propio: todo sale por la `Session` del héroe al que afecta (I8).
 */
export interface HeroTeamRuntime {
  /** `TeamClient` vigente de cada sesión (uno por conexión). */
  readonly clients: TeamClientSource;
  readonly dashboard: TeamDashboard;
  readonly planner: TeamPlanner;
  readonly follow: WorldFollow;
  readonly preparation: TeamPreparation;
  readonly transfer: InventoryTransfer;
  readonly questSync: QuestSync;
}

export interface HeroesController {
  readonly manager: HeroesManager;
  readonly launcher: HeroLauncher;
  /** Roster vigente que usa el lanzador (servidor y personaje guardados por perfil). */
  roster(): HeroesRoster;
  setRoster(roster: HeroesRoster): void;
  /** Activa el modo Héroes y manda `YHQE1` a las sesiones ya en el mundo (I7). */
  enable(): void;
  /** Estado de la sesión `id`, `null` si no existe. Misma identidad mientras no cambie. */
  sessionState(id: SessionId): SessionState | null;
  /** Sesión `id` del registro, `null` si no existe (solo la usan los ganchos de pruebas). */
  session(id: SessionId): Session | null;
  /** Avisa con cualquier cambio de cualquier sesión (para `useHeroCard`). Devuelve la baja. */
  subscribeSessions(listener: () => void): () => void;
  /** Orquestadores del equipo; `null` con el modo Héroes apagado. Misma identidad mientras vivan. */
  team(): HeroTeamRuntime | null;
  /** Avisa cuando se crean o se cierran los orquestadores. Devuelve la baja. */
  subscribeTeam(listener: () => void): () => void;
  /** `heroes.preferences` vigentes (las leen el planificador y el seguimiento). */
  setPreferences(preferences: HeroesPreferences): void;
  dispose(): void;
}

interface Tracked {
  readonly session: Session;
  readonly epoch: number;
  readonly off: () => void;
  /** `TeamClient` de esta conexión mientras existen los orquestadores. */
  client: TeamClient | null;
}

const defaultUuid = (): string => crypto.randomUUID();

export function createHeroesController(
  deps: HeroesControllerDeps,
): HeroesController {
  const { registry } = deps;
  const tracked = new Map<SessionId, Tracked>();
  const listeners = new Set<() => void>();
  let roster: HeroesRoster = EMPTY_HEROES_ROSTER;
  let preferences: HeroesPreferences = DEFAULT_HEROES_PREFERENCES;
  let launcher: HeroLauncher | null = null;
  let team: HeroTeamRuntime | null = null;
  const teamListeners = new Set<() => void>();
  /** Dentro de `enable()`: los orquestadores se crean después de mandar `YHQE1`. */
  let enabling = false;
  let disposed = false;
  const uuid = deps.uuid ?? defaultUuid;

  const notifySessions = (): void => {
    for (const l of [...listeners]) l();
  };

  const manager = createHeroesManager({
    clock: deps.clock,
    opener: (args) =>
      launcher === null
        ? Promise.reject(new Error("closed"))
        : launcher.opener(args),
    closer: (id, epoch) =>
      launcher === null ? Promise.resolve() : launcher.closer(id, epoch),
  });

  /**
   * `YHQE1` (I7) a una sesión que ya tiene personaje si el modo está activo. La intención es
   * idempotente por conexión, así que no choca con la que pide el lanzador en sus conexiones; aquí
   * cubre la principal, que entra a mano.
   */
  const ensureHeroesEnabled = (session: Session, state: SessionState): void => {
    if (!manager.enabled || state.character === null) return;
    if (state.phase !== "entering" && state.phase !== "world") return;
    if (state.demonis[HEROES_ENABLED_FLAG] === true) return;
    session.do({ type: "heroesEnable" });
  };

  /** Suscribe `session` con el `epoch` de su conexión; su `seq` empieza en 1. */
  const track = (session: Session, epoch: number): void => {
    tracked.get(session.id)?.off();
    const id = session.id;
    let prev = createInitialState(id);
    let n = 0;
    const seq = (): number => {
      n += 1;
      return n;
    };
    const feed = (next: SessionState): void => {
      const events = [
        ...deriveHeroEvents(prev, next, seq),
        ...deriveHeroFightEvents(prev, next, seq),
      ];
      prev = next;
      // `YHQE1` antes de que el gestor vea la fila en el mundo: los orquestadores reaccionan a
      // `receive` (el seguimiento manda `world-follow`) y el servidor ignora un `YHT` sin él.
      ensureHeroesEnabled(session, next);
      for (const ev of events) {
        if (manager.receive(id, epoch, ev)) team?.dashboard.notify(id, ev);
      }
      notifySessions();
    };
    const off = session.subscribe(feed);
    tracked.set(id, {
      session,
      epoch,
      off,
      client: team === null ? null : newClient(session),
    });
    const current = session.getState();
    if (current !== prev) feed(current);
  };

  const untrack = (id: SessionId): void => {
    const entry = tracked.get(id);
    entry?.off();
    entry?.client?.close();
    tracked.delete(id);
  };

  /** `TeamClient` nuevo para una conexión: `seq` vuelve a 1, como en el servidor (§11). */
  function newClient(session: Session): TeamClient {
    return createTeamClient({ session, clock: deps.clock, uuid });
  }

  const clients: TeamClientSource = {
    get: (id) => tracked.get(id)?.client ?? undefined,
  };
  const lookup: HeroSessionLookup = { get: (id) => registry.get(id) };

  const notifyTeam = (): void => {
    for (const l of [...teamListeners]) l();
  };

  function openTeam(): void {
    if (team !== null || disposed) return;
    for (const entry of tracked.values()) {
      entry.client?.close();
      entry.client = newClient(entry.session);
    }
    const { clock } = deps;
    const prefs = (): HeroesPreferences => preferences;
    const dashboard = createTeamDashboard({ manager, clients, clock });
    const planner = createTeamPlanner({
      manager,
      clients,
      dashboard,
      prefs,
      clock,
      uuid,
    });
    const follow = createWorldFollow({
      manager,
      sessions: lookup,
      clients,
      dashboard,
      prefs,
      clock,
    });
    team = {
      clients,
      dashboard,
      planner,
      follow,
      preparation: createTeamPreparation({ manager, sessions: lookup, clock }),
      transfer: createInventoryTransfer({ manager, sessions: lookup, clock }),
      questSync: createQuestSync({ manager, sessions: lookup }),
    };
    notifyTeam();
  }

  function closeTeam(): void {
    const current = team;
    if (current === null) return;
    team = null;
    current.questSync.close();
    current.transfer.close();
    current.preparation.close();
    current.follow.close();
    current.planner.close();
    current.dashboard.close();
    for (const entry of tracked.values()) {
      entry.client?.close();
      entry.client = null;
    }
    notifyTeam();
  }

  /** Los orquestadores siguen al modo: se crean al activarlo y se cierran al apagarlo. */
  function syncTeam(): void {
    if (disposed || enabling) return;
    if (manager.enabled) openTeam();
    else closeTeam();
  }

  const port: HeroSessionPort = {
    create(id, epoch) {
      const old = registry.get(id);
      if (old !== undefined) {
        untrack(id);
        registry.remove(id);
        old.dispose();
      }
      const session = deps.createSession(id);
      registry.add(session);
      track(session, epoch);
      notifySessions();
      return session;
    },
    get: (id) => registry.get(id),
    release(id) {
      const session = registry.get(id);
      untrack(id);
      if (session === undefined) return;
      if (id === PRIMARY_SESSION_ID) {
        // `h1` existe siempre (pantallas del sprint 15): se cambia por una sesión nueva en `idle`,
        // sin enlazar; volver a enlazarla es `connect("h1")` (panel «Conectar»).
        const fresh = deps.createSession(id);
        registry.add(fresh);
        session.dispose();
      } else {
        registry.remove(id);
        session.dispose();
      }
      syncActive();
      notifySessions();
    },
  };

  launcher = createHeroLauncher({
    manager,
    sessions: port,
    secrets: deps.secrets,
    roster: () => roster,
    clock: deps.clock,
    ...(deps.language === undefined ? {} : { language: deps.language }),
  });

  let shownId: SessionId | null = null;
  /** Lleva `activeId` del gestor al registro; una sola vez por cambio (I3). */
  function syncActive(): void {
    if (disposed) return;
    const activeId = manager.snapshot().activeId;
    if (activeId === null || registry.get(activeId) === undefined) return;
    const changed = activeId !== shownId;
    shownId = activeId;
    if (registry.active()?.id !== activeId) registry.setActive(activeId);
    if (changed) deps.focusWorld?.();
  }

  // La principal: la sesión `h1` del flujo del sprint 15, enlazada sin abrir nada.
  const primary = registry.get(PRIMARY_SESSION_ID);
  if (primary === undefined) {
    throw new Error("createHeroesController: falta la sesión h1");
  }
  manager.attachPrimary();
  const primaryRow = manager
    .snapshot()
    .sessions.find((r) => r.id === PRIMARY_SESSION_ID);
  track(primary, primaryRow?.epoch ?? 1);
  shownId = manager.snapshot().activeId;
  const offChange = manager.on("change", () => {
    syncTeam();
    syncActive();
  });

  return {
    manager,
    launcher,
    roster: () => roster,
    setRoster(next) {
      roster = next;
    },
    enable() {
      // Primero `YHQE1` en todas las conexiones y después los orquestadores (el seguimiento
      // manda `world-follow` al crearse).
      enabling = true;
      try {
        manager.enable();
        launcher?.enableAll();
        for (const { session } of tracked.values()) {
          ensureHeroesEnabled(session, session.getState());
        }
      } finally {
        enabling = false;
      }
      syncTeam();
    },
    sessionState: (id) => registry.get(id)?.getState() ?? null,
    session: (id) => registry.get(id) ?? null,
    subscribeSessions(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    team: () => team,
    subscribeTeam(listener) {
      teamListeners.add(listener);
      return () => {
        teamListeners.delete(listener);
      };
    },
    setPreferences(next) {
      preferences = next;
    },
    dispose() {
      if (disposed) return;
      closeTeam();
      disposed = true;
      offChange();
      launcher?.dispose();
      for (const id of [...tracked.keys()]) untrack(id);
      listeners.clear();
      teamListeners.clear();
    },
  };
}

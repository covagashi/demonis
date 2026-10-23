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
 */

import {
  type Clock,
  createHeroesManager,
  createHeroLauncher,
  createInitialState,
  deriveHeroEvents,
  deriveHeroFightEvents,
  EMPTY_HEROES_ROSTER,
  type HeroesManager,
  type HeroesRoster,
  type HeroLauncher,
  type HeroSecretsSource,
  type HeroSessionPort,
  PRIMARY_SESSION_ID,
  type Session,
  type SessionId,
  type SessionState,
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
  /** Avisa con cualquier cambio de cualquier sesión (para `useHeroCard`). Devuelve la baja. */
  subscribeSessions(listener: () => void): () => void;
  dispose(): void;
}

interface Tracked {
  readonly session: Session;
  readonly epoch: number;
  readonly off: () => void;
}

export function createHeroesController(
  deps: HeroesControllerDeps,
): HeroesController {
  const { registry } = deps;
  const tracked = new Map<SessionId, Tracked>();
  const listeners = new Set<() => void>();
  let roster: HeroesRoster = EMPTY_HEROES_ROSTER;
  let launcher: HeroLauncher | null = null;
  let disposed = false;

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
      for (const ev of events) manager.receive(id, epoch, ev);
      notifySessions();
      ensureHeroesEnabled(session, next);
    };
    const off = session.subscribe(feed);
    tracked.set(id, { session, epoch, off });
    const current = session.getState();
    if (current !== prev) feed(current);
  };

  const untrack = (id: SessionId): void => {
    tracked.get(id)?.off();
    tracked.delete(id);
  };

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
  const offChange = manager.on("change", () => syncActive());

  return {
    manager,
    launcher,
    roster: () => roster,
    setRoster(next) {
      roster = next;
    },
    enable() {
      manager.enable();
      launcher?.enableAll();
      for (const { session } of tracked.values()) {
        ensureHeroesEnabled(session, session.getState());
      }
    },
    sessionState: (id) => registry.get(id)?.getState() ?? null,
    subscribeSessions(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      offChange();
      launcher?.dispose();
      for (const id of [...tracked.keys()]) untrack(id);
      listeners.clear();
    },
  };
}

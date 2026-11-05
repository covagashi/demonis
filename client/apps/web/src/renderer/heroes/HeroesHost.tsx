/**
 * `HeroesHost` (sprint 19, T7; `docs/heroes.md` §2 y §9): une sesiones, gestor, mundo, HUD, audio y
 * foco. La lógica sin React está en `controller.ts`; aquí van el contexto de la app, los atajos
 * (T6), la fuente del audio, la carga de `heroes.*` del almacén y el hueco del panel (T8).
 *
 * Con el modo Héroes apagado no cambia nada visible: `h1` sigue siendo la única sesión y los atajos
 * no hacen nada salvo `Alt+H` (abre el panel, que permite activarlo).
 *
 * Además guarda lo que cambia el panel (`heroes.*` con `heroesStore`, `settings.heroes.enabled`),
 * recrea las filas guardadas como desconectadas al activar el modo (`restoreRows`) y pone al día
 * `heroes.roster` con los personajes conectados (`rosterWithSessions`).
 */

import {
  createInitialState,
  DEFAULT_HEROES_CONTROLS,
  DEFAULT_HEROES_PREFERENCES,
  EMPTY_HEROES_ROSTER,
  type FollowGraphics,
  type HeroCard,
  type HeroesControls,
  type HeroesPreferences,
  type HeroesRoster,
  type HeroesSnapshot,
  type HeroesStoreBackend,
  type HeroTeamView,
  heroesStore,
  type InventoryTransfer,
  type LangData,
  type ParseResult,
  parseControls,
  parsePreferences,
  parseRoster,
  type QuestSync,
  type RosterSlot,
  rosterWithSessions,
  type SessionId,
  type SessionState,
  selectHeroCard,
  type TeamPlanner,
  type TeamPreparation,
  type WorldFollow,
} from "@dc/game-core";
import { isShortcutRecording, TurnQueueStrip } from "@dc/ui";
import {
  createContext,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { setAudioGateSource } from "./audioGate";
import type { HeroesController, HeroTeamRuntime } from "./controller";
import { focusWorld } from "./focus";
import {
  type HeroesSettingsStore,
  readHeroesEnabled,
  writeHeroesEnabled,
} from "./heroesSettings";
import type { HeroSecrets } from "./heroSecrets";
import { restoreRows } from "./restoreRows";
import { installHeroesTestHooks } from "./testHooks";
import { installTurnAttention, type WindowApi } from "./turnAttentionHost";
import { useHeroShortcuts } from "./useHeroShortcuts";

/**
 * Orquestadores del equipo (sprint 20; `docs/heroes.md` §9.5 y §11): planificador (T6),
 * seguimiento a pie (T8), respaldo por comandos (T10) y avisos de misión sincronizada (T10). Los
 * crea el controlador con el modo Héroes activo (`controller.team()`); con el modo apagado
 * `HeroesPanelApi.team` es `null` y el panel deshabilita lo que depende de ellos.
 */
export interface HeroTeamOrchestrators {
  readonly planner: TeamPlanner;
  readonly follow: WorldFollow | null;
  readonly preparation: TeamPreparation | null;
  readonly questSync?: QuestSync | null;
}

/** Lo que recibe el panel Héroes (T8) al montarse en `HeroesPanelSlot`. */
export interface HeroesPanelApi {
  readonly controller: HeroesController;
  readonly controls: HeroesControls;
  readonly preferences: HeroesPreferences;
  /** Error de carga de `heroes.*` («Ajustes de equipo no válidos; el fichero se conserva»). */
  readonly storeError: string | null;
  /** `heroes.roster` vigente (huecos guardados y composiciones). */
  readonly roster: HeroesRoster;
  /** Credenciales (`window.dc.secrets` y memoria); `null` sin puente. */
  readonly secrets: HeroSecrets | null;
  /** Sprint 20: orquestadores del equipo (`controller.team()`); `null` con el modo apagado. */
  readonly team: HeroTeamOrchestrators | null;
  /**
   * Sprint 20 (T12): transferencia de objetos entre héroes (`createInventoryTransfer`, T9). Sin
   * ella (`null` o ausente), la pestaña «Inventarios» deja «Enviar» deshabilitado.
   */
  readonly transfer?: InventoryTransfer | null;
  close(): void;
  /**
   * Valida, aplica al momento y guarda con `heroesStore` (sin almacén, solo en memoria). Si el
   * almacén falla, el valor sigue vivo en memoria y la promesa trae el error.
   */
  saveRoster(
    next: HeroesRoster | ((current: HeroesRoster) => HeroesRoster),
  ): Promise<ParseResult<HeroesRoster>>;
  savePreferences(
    next: HeroesPreferences,
  ): Promise<ParseResult<HeroesPreferences>>;
  saveControls(next: HeroesControls): Promise<ParseResult<HeroesControls>>;
  /**
   * Activa (`controller.enable`, `YHQE1`, filas guardadas como desconectadas) o desactiva
   * (`manager.disable`) el modo, y lo guarda en `settings.heroes.enabled`.
   */
  setEnabled(enabled: boolean): void;
  /** La pestaña «Atajos» graba una combinación: los atajos de Héroes se suspenden. */
  setRecording(recording: boolean): void;
}

interface HeroesContextValue {
  readonly controller: HeroesController;
  readonly lang: LangData;
  readonly now: () => number;
  readonly panelOpen: boolean;
  setPanelOpen(open: boolean): void;
  readonly panel: HeroesPanelApi;
  readonly renderPanel: ((api: HeroesPanelApi) => ReactNode) | undefined;
  /** Orquestadores vivos del controlador (sprint 20); `null` con el modo apagado. */
  readonly runtime: HeroTeamRuntime | null;
}

const HeroesContext = createContext<HeroesContextValue | null>(null);

function useHeroesContext(): HeroesContextValue {
  const value = useContext(HeroesContext);
  if (value === null) throw new Error("useHeroes: falta <HeroesHost>");
  return value;
}

export interface HeroesHostProps {
  readonly controller: HeroesController;
  readonly lang: LangData;
  /** Reloj de la app (por defecto `Date.now`), para `useHeroCard`. */
  readonly now?: () => number;
  /** `window.dc.store` (claves `heroes.*`); sin él, valores por defecto. */
  readonly store?: HeroesStoreBackend;
  /** `window.dc.store` (clave `settings`, para `settings.heroes.enabled`). */
  readonly settings?: HeroesSettingsStore;
  /** Credenciales para el diálogo de cuenta (`heroSecrets.ts`). */
  readonly secrets?: HeroSecrets;
  /**
   * Sprint 20: sustituye a los orquestadores del controlador (`controller.team()`); solo para
   * demos y pruebas. Sin la prop, el panel recibe los del controlador.
   */
  readonly team?: HeroTeamOrchestrators;
  /** Sprint 20 (T12): sustituye a la transferencia del controlador (demos y pruebas). */
  readonly transfer?: InventoryTransfer;
  /**
   * Panel Héroes (T8): lo monta `HeroesPanelSlot` mientras `panelOpen`. Sin él, el hueco queda
   * vacío (`Alt+H` solo cambia el estado).
   */
  readonly renderPanel?: (api: HeroesPanelApi) => ReactNode;
  /** `window.dc.window` (título y parpadeo con `turn-active`, T5); sin él, sin aviso. */
  readonly windowApi?: WindowApi;
  /** Modo de pruebas: instala `window.__dcHeroes` (`testHooks.ts`). */
  readonly testHooks?: {
    sendCounts: () => Record<SessionId, number>;
  };
  readonly children: ReactNode;
}

export function HeroesHost({
  controller,
  lang,
  now = Date.now,
  store,
  settings,
  secrets,
  team,
  transfer,
  renderPanel,
  windowApi,
  testHooks,
  children,
}: HeroesHostProps): ReactElement {
  const [panelOpen, setPanelOpen] = useState(false);
  const [controls, setControls] = useState<HeroesControls>(
    DEFAULT_HEROES_CONTROLS,
  );
  const [preferences, setPreferences] = useState<HeroesPreferences>(
    DEFAULT_HEROES_PREFERENCES,
  );
  const [storeError, setStoreError] = useState<string | null>(null);
  const [roster, setRosterState] = useState<HeroesRoster>(EMPTY_HEROES_ROSTER);
  const [recording, setRecording] = useState(false);
  const rosterRef = useRef(roster);
  /** El roster guardado ya se leyó: hasta entonces no se escribe nada. */
  const [loaded, setLoaded] = useState(store === undefined);
  const persist = useMemo(
    () => (store === undefined ? null : heroesStore(store)),
    [store],
  );

  const applyRoster = useCallback(
    (next: HeroesRoster) => {
      rosterRef.current = next;
      setRosterState(next);
      controller.setRoster(next);
    },
    [controller],
  );

  // Audio: la fuente del filtro es el gestor (se reevalúa en cada consulta con su snapshot).
  useEffect(() => {
    setAudioGateSource(controller.manager);
    return () => setAudioGateSource(null);
  }, [controller]);

  // `heroes.roster`, `heroes.preferences` y `heroes.controls` (T4).
  // Si el modo estaba activo (`settings.heroes.enabled`), se activa y las filas guardadas vuelven
  // como desconectadas (no se conecta nada solo).
  useEffect(() => {
    if (persist === null) return;
    let live = true;
    void (async () => {
      const got = await persist.load();
      const wasEnabled = await readHeroesEnabled(settings);
      if (!live) return;
      applyRoster(got.roster);
      setControls(got.controls);
      setPreferences(got.preferences);
      const first = Object.values(got.errors)[0];
      setStoreError(first ?? null);
      if (wasEnabled && !controller.manager.enabled) {
        controller.enable();
        restoreRows(controller.manager, got.roster.slots);
      }
      setLoaded(true);
    })().catch(() => {});
    return () => {
      live = false;
    };
  }, [controller, persist, settings, applyRoster]);

  const saveRoster = useCallback(
    async (
      next: HeroesRoster | ((current: HeroesRoster) => HeroesRoster),
    ): Promise<ParseResult<HeroesRoster>> => {
      const parsed = parseRoster(
        typeof next === "function" ? next(rosterRef.current) : next,
      );
      if (!parsed.ok) return parsed;
      applyRoster(parsed.value);
      return persist === null ? parsed : persist.saveRoster(parsed.value);
    },
    [applyRoster, persist],
  );
  const savePreferences = useCallback(
    async (
      next: HeroesPreferences,
    ): Promise<ParseResult<HeroesPreferences>> => {
      const parsed = parsePreferences(next);
      if (!parsed.ok) return parsed;
      // Al controlador ya, sin esperar al efecto del render: quien espera esta promesa (p. ej.
      // `follow.invalidate()` del panel) tiene que ver las preferencias nuevas.
      controller.setPreferences(parsed.value);
      setPreferences(parsed.value);
      return persist === null ? parsed : persist.savePreferences(parsed.value);
    },
    [controller, persist],
  );
  const saveControls = useCallback(
    async (next: HeroesControls): Promise<ParseResult<HeroesControls>> => {
      const parsed = parseControls(next);
      if (!parsed.ok) return parsed;
      // Los atajos nuevos valen desde ya (el listener lee las opciones en cada pulsación).
      setControls(parsed.value);
      return persist === null ? parsed : persist.saveControls(parsed.value);
    },
    [persist],
  );
  const setEnabled = useCallback(
    (enabled: boolean) => {
      const { manager } = controller;
      if (enabled) {
        if (!manager.enabled) controller.enable();
        restoreRows(manager, rosterRef.current.slots);
      } else if (manager.enabled) {
        manager.disable();
      }
      void writeHeroesEnabled(settings, enabled);
    },
    [controller, settings],
  );

  // `heroes.roster` al día con las filas del gestor: `label` = nombre del personaje si lo hay
  // (`rosterWithSessions`) y, tras la primera conexión, el personaje y el servidor de cada perfil.
  useEffect(() => {
    if (!loaded) return;
    const sync = (snapshot: HeroesSnapshot): void => {
      if (!snapshot.enabled) return;
      const current = rosterRef.current;
      const merged = rosterWithSessions(current, snapshot);
      const slots = merged.slots.map((slot): RosterSlot => {
        const row = snapshot.sessions.find(
          (r) => r.profileKey === slot.profileKey,
        );
        if (row?.character == null || row.status === "disconnected") {
          return slot;
        }
        const serverId =
          slot.serverId ??
          controller.sessionState(row.id)?.account?.selectedServerId ??
          undefined;
        return {
          ...slot,
          characterId: slot.characterId ?? row.character.id,
          ...(serverId === undefined ? {} : { serverId }),
        };
      });
      if (JSON.stringify(slots) === JSON.stringify(current.slots)) return;
      void saveRoster({ ...merged, slots });
    };
    sync(controller.manager.snapshot());
    return controller.manager.on("change", sync);
  }, [controller, loaded, saveRoster]);

  // Sprint 20: orquestadores del equipo (existen solo con el modo activo). Leen las preferencias
  // vigentes; el panel abierto refresca la foto `read` cada 10 s (T3, paso 5).
  const runtime = useSyncExternalStore(
    controller.subscribeTeam,
    controller.team,
    controller.team,
  );
  useEffect(() => {
    controller.setPreferences(preferences);
  }, [controller, preferences]);
  useEffect(() => {
    runtime?.dashboard.setPanelOpen(panelOpen);
  }, [runtime, panelOpen]);
  const runtimeRef = useRef(runtime);
  runtimeRef.current = runtime;

  const togglePanel = useCallback(() => setPanelOpen((open) => !open), []);
  // Sprint 20 (T8, `docs/heroes.md` §13.10): el atajo `leader` recibe
  // `confirmedMasterId = follow.leader()?.id ?? null`. Es un getter: el listener lee las opciones
  // en cada pulsación y así usa el maestro efectivo de ese momento. Sin `WorldFollow` (modo
  // apagado), `null` y vale el respaldo de `selectLeader` (previsto, si no la principal).
  useHeroShortcuts({
    manager: controller.manager,
    controls,
    preferences,
    get confirmedMasterId(): SessionId | null {
      return runtimeRef.current?.follow.leader()?.id ?? null;
    },
    panelOpen,
    // La grabación del panel Héroes o la de la pestaña Atajos de Opciones (sprint 30, T9).
    get suspended(): boolean {
      return recording || isShortcutRecording();
    },
    onTogglePanel: togglePanel,
    focusWorld: () => {
      focusWorld();
    },
  });

  // Aviso de turno: título «Te toca: <nombre> · Demonis» y parpadeo si la ventana no tiene foco.
  useEffect(() => {
    if (windowApi === undefined || typeof window === "undefined") return;
    return installTurnAttention({
      manager: controller.manager,
      win: windowApi,
      focus: window,
    });
  }, [controller, windowApi]);

  const sendCounts = testHooks?.sendCounts;
  useEffect(() => {
    if (secrets === undefined || sendCounts === undefined) return;
    return installHeroesTestHooks({ controller, secrets, sendCounts });
  }, [controller, secrets, sendCounts]);

  const panel = useMemo<HeroesPanelApi>(
    () => ({
      controller,
      controls,
      preferences,
      storeError,
      roster,
      secrets: secrets ?? null,
      team: team ?? runtime,
      transfer: transfer ?? runtime?.transfer ?? null,
      close: () => setPanelOpen(false),
      saveRoster,
      savePreferences,
      saveControls,
      setEnabled,
      setRecording,
    }),
    [
      controller,
      controls,
      preferences,
      storeError,
      roster,
      secrets,
      team,
      transfer,
      runtime,
      saveRoster,
      savePreferences,
      saveControls,
      setEnabled,
    ],
  );
  const value = useMemo<HeroesContextValue>(
    () => ({
      controller,
      lang,
      now,
      panelOpen,
      setPanelOpen,
      panel,
      renderPanel,
      runtime,
    }),
    [controller, lang, now, panelOpen, panel, renderPanel, runtime],
  );
  return (
    <HeroesContext.Provider value={value}>{children}</HeroesContext.Provider>
  );
}

/**
 * Punto de montaje del panel Héroes (T8): va en `hudWindows` de `GameLayout` (sobre el mundo y el
 * banner, como el panel de 440×800 de la maqueta). Pinta `renderPanel` de `HeroesHost` mientras el
 * panel está abierto; sin `HeroesHost` (modo réplica) o sin `renderPanel`, nada.
 */
export function HeroesPanelSlot(): ReactElement | null {
  const value = useContext(HeroesContext);
  if (value === null || !value.panelOpen || value.renderPanel === undefined) {
    return null;
  }
  return <>{value.renderPanel(value.panel)}</>;
}

/**
 * Cola de turnos del equipo (sprint 20, T11): `TurnQueueStrip` arriba del mundo, en la capa de
 * pelea (`hudFight` de `GameLayout`). Solo pinta durante una pelea con héroes del equipo; un clic
 * en un retrato es `manager.select`. Sin `HeroesHost` (modo réplica), nada.
 */
export function HeroesTurnQueueSlot({
  assetsBaseUrl,
}: {
  assetsBaseUrl: string;
}): ReactElement | null {
  const value = useContext(HeroesContext);
  if (value === null) return null;
  return <TurnQueueView assetsBaseUrl={assetsBaseUrl} />;
}

function TurnQueueView({
  assetsBaseUrl,
}: {
  assetsBaseUrl: string;
}): ReactElement | null {
  const { controller } = useHeroesContext();
  const snapshot = useHeroes();
  return (
    <TurnQueueStrip
      snapshot={snapshot}
      portraitUrl={(session) => {
        const classId = session.character?.classId ?? null;
        return classId === null
          ? null
          : `${assetsBaseUrl}artworks/symbols/${classId}.webp`;
      }}
      onSelect={(id) => {
        try {
          controller.manager.select(id);
        } catch {
          // Fila no disponible: el clic no hace nada.
        }
      }}
    />
  );
}

/**
 * Estado del panel: abierto o cerrado y cómo cambiarlo (botón «Héroes» del banner, T8). `null` sin
 * `HeroesHost` (modo réplica): el botón sale deshabilitado.
 */
export function useHeroesPanel(): {
  open: boolean;
  setOpen(open: boolean): void;
  /** `heroes.controls` vigentes (la pestaña Atajos de Opciones los enseña, sprint 30). */
  controls: HeroesControls;
} | null {
  const value = useContext(HeroesContext);
  if (value === null) return null;
  return {
    open: value.panelOpen,
    setOpen: value.setPanelOpen,
    controls: value.panel.controls,
  };
}

/** C8 (sprint 19): snapshot del gestor con `useSyncExternalStore` sobre `on("change")`. */
export function useHeroes(): HeroesSnapshot {
  const { controller } = useHeroesContext();
  const { manager } = controller;
  const subscribe = useCallback(
    (cb: () => void) => manager.on("change", cb),
    [manager],
  );
  return useSyncExternalStore(subscribe, manager.snapshot, manager.snapshot);
}

/** C8 (sprint 19): `selectHeroCard` del estado de esa sesión con el lang y la hora de la app. */
export function useHeroCard(sessionId: SessionId): HeroCard {
  const { controller, lang, now } = useHeroesContext();
  const read = useCallback(
    (): SessionState | null => controller.sessionState(sessionId),
    [controller, sessionId],
  );
  const state = useSyncExternalStore(controller.subscribeSessions, read, read);
  return useMemo(
    () =>
      selectHeroCard(state ?? createInitialState(sessionId), {
        lang,
        now: now(),
      }),
    [state, sessionId, lang, now],
  );
}

/**
 * `useHeroCard` para varias sesiones a la vez (el panel pinta una tarjeta por fila y el número de
 * filas cambia, así que no puede llamar a `useHeroCard` en un bucle). Misma derivación.
 */
export function useHeroCards(
  sessionIds: readonly SessionId[],
): Readonly<Partial<Record<SessionId, HeroCard>>> {
  const { controller, lang, now } = useHeroesContext();
  const key = sessionIds.join(",");
  const cache = useRef<readonly (SessionState | null)[]>([]);
  const read = useCallback((): readonly (SessionState | null)[] => {
    const next = key === "" ? [] : key.split(",").map(controller.sessionState);
    const prev = cache.current;
    if (
      prev.length === next.length &&
      prev.every((state, i) => state === next[i])
    ) {
      return prev;
    }
    cache.current = next;
    return next;
  }, [controller, key]);
  const states = useSyncExternalStore(controller.subscribeSessions, read, read);
  return useMemo(() => {
    const at = now();
    const cards: Partial<Record<SessionId, HeroCard>> = {};
    const ids = key === "" ? [] : key.split(",");
    ids.forEach((id, i) => {
      cards[id] = selectHeroCard(states[i] ?? createInitialState(id), {
        lang,
        now: at,
      });
    });
    return cards;
  }, [states, key, lang, now]);
}

/** Algo con `snapshot()` y `on("change")` (orquestadores del sprint 20). */
export interface SnapshotSource<T> {
  snapshot(): T;
  on(event: "change", cb: (snapshot: T) => void): () => void;
}

const NO_SNAPSHOT = (): null => null;
const NO_SUBSCRIBE = (): (() => void) => () => {};

/** `useSyncExternalStore` sobre una fuente que puede faltar (orquestador aún no creado). */
export function useOptionalSnapshot<T>(
  source: SnapshotSource<T> | null,
): T | null {
  const subscribe = useMemo(
    () =>
      source === null
        ? NO_SUBSCRIBE
        : (cb: () => void) => source.on("change", () => cb()),
    [source],
  );
  const read = useMemo(
    () => (source === null ? NO_SNAPSHOT : () => source.snapshot()),
    [source],
  );
  return useSyncExternalStore(subscribe, read, read);
}

/**
 * C8 (sprint 20): instantáneas de la foto del equipo (T3), el plan (T6), el seguimiento (T8) y la
 * transferencia (T9) de los orquestadores del controlador. `null` con el modo Héroes apagado
 * (no existen) o sin `HeroesHost`. Mismo objeto mientras ninguna cambie.
 */
export function useHeroTeam(): HeroTeamView | null {
  const value = useContext(HeroesContext);
  const runtime = value?.runtime ?? null;
  const dashboard = useOptionalSnapshot(runtime?.dashboard ?? null);
  const plan = useOptionalSnapshot(runtime?.planner ?? null);
  const follow = useOptionalSnapshot(runtime?.follow ?? null);
  const transfer = useOptionalSnapshot(runtime?.transfer ?? null);
  return useMemo(
    () =>
      dashboard === null ||
      plan === null ||
      follow === null ||
      transfer === null
        ? null
        : { dashboard, plan, follow, transfer },
    [dashboard, plan, follow, transfer],
  );
}

/** Lo que `WorldHost` pasa a `selectWorldModel` como `heroTeam` (sprint 20, T8; §13.9). */
export interface HeroWorldTeam {
  readonly graphics: FollowGraphics;
  readonly characterIds: ReadonlySet<number>;
}

/**
 * Gráficos del seguimiento (`heroes.preferences.follow.graphics`) e ids de personaje del equipo
 * conectado, para el modelo del mundo. `undefined` sin `HeroesHost` o con el modo apagado (el
 * mundo se pinta como en el sprint 18). El conjunto conserva su identidad mientras no cambien los
 * ids, porque `selectWorldModel` lo compara por identidad. El id propio lo añade el selector
 * (`WorldHeroTeam.ownId`, personaje de la sesión mostrada).
 */
export function useHeroWorldTeam(): HeroWorldTeam | undefined {
  const value = useContext(HeroesContext);
  const manager = value?.controller.manager ?? null;
  const subscribe = useCallback(
    (cb: () => void) =>
      manager === null ? () => {} : manager.on("change", cb),
    [manager],
  );
  const read = useCallback((): string => {
    if (manager === null) return "";
    const snapshot = manager.snapshot();
    if (!snapshot.enabled) return "";
    const ids = snapshot.sessions
      .filter((s) => s.status === "connected" && s.character !== null)
      .map((s) => Number(s.character?.id))
      .filter((id) => Number.isFinite(id))
      .sort((a, b) => a - b);
    return `on:${ids.join(",")}`;
  }, [manager]);
  const key = useSyncExternalStore(subscribe, read, read);
  const graphics = value?.panel.preferences.follow.graphics ?? null;
  const characterIds = useMemo(() => {
    const list = key.slice(3);
    return new Set<number>(list === "" ? [] : list.split(",").map(Number));
  }, [key]);
  return useMemo(
    () =>
      key === "" || graphics === null ? undefined : { graphics, characterIds },
    [key, graphics, characterIds],
  );
}

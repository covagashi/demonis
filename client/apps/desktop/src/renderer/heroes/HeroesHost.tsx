/**
 * `HeroesHost` (sprint 19, T7; `docs/heroes.md` §2 y §9): une sesiones, gestor, mundo, HUD, audio y
 * foco. La lógica sin React está en `controller.ts`; aquí van el contexto de la app, los atajos
 * (T6), la fuente del audio, la carga de `heroes.*` del almacén y el hueco del panel (T8).
 *
 * Con el modo Héroes apagado no cambia nada visible: `h1` sigue siendo la única sesión, los atajos
 * no hacen nada salvo `Alt+H` y el hueco del panel está vacío.
 */

import {
  createInitialState,
  DEFAULT_HEROES_CONTROLS,
  DEFAULT_HEROES_PREFERENCES,
  type HeroCard,
  type HeroesControls,
  type HeroesPreferences,
  type HeroesSnapshot,
  type HeroesStoreBackend,
  heroesStore,
  type LangData,
  type SessionId,
  type SessionState,
  selectHeroCard,
} from "@dc/game-core";
import {
  createContext,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

import { setAudioGateSource } from "./audioGate";
import type { HeroesController } from "./controller";
import { focusWorld } from "./focus";
import { installHeroesTestHooks } from "./testHooks";
import { useHeroShortcuts } from "./useHeroShortcuts";

/** Lo que recibe el panel Héroes (T8) al montarse en `HeroesPanelSlot`. */
export interface HeroesPanelApi {
  readonly controller: HeroesController;
  readonly controls: HeroesControls;
  readonly preferences: HeroesPreferences;
  /** Error de carga de `heroes.*` («Ajustes de equipo no válidos; el fichero se conserva»). */
  readonly storeError: string | null;
  close(): void;
}

interface HeroesContextValue {
  readonly controller: HeroesController;
  readonly lang: LangData;
  readonly now: () => number;
  readonly panelOpen: boolean;
  setPanelOpen(open: boolean): void;
  readonly panel: HeroesPanelApi;
  readonly renderPanel: ((api: HeroesPanelApi) => ReactNode) | undefined;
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
  /**
   * Panel Héroes (T8): lo monta `HeroesPanelSlot` mientras `panelOpen`. Sin él, el hueco queda
   * vacío (`Alt+H` solo cambia el estado).
   */
  readonly renderPanel?: (api: HeroesPanelApi) => ReactNode;
  /** Modo de pruebas: instala `window.__dcHeroes` (`testHooks.ts`). */
  readonly testHooks?: {
    secrets: Map<string, string>;
    sendCounts: () => Record<SessionId, number>;
  };
  readonly children: ReactNode;
}

export function HeroesHost({
  controller,
  lang,
  now = Date.now,
  store,
  renderPanel,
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

  // Audio: la fuente del filtro es el gestor (se reevalúa en cada consulta con su snapshot).
  useEffect(() => {
    setAudioGateSource(controller.manager);
    return () => setAudioGateSource(null);
  }, [controller]);

  // `heroes.roster`, `heroes.preferences` y `heroes.controls` (T4).
  useEffect(() => {
    if (store === undefined) return;
    let live = true;
    void heroesStore(store)
      .load()
      .then((loaded) => {
        if (!live) return;
        controller.setRoster(loaded.roster);
        setControls(loaded.controls);
        setPreferences(loaded.preferences);
        const first = Object.values(loaded.errors)[0];
        setStoreError(first ?? null);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [controller, store]);

  const togglePanel = useCallback(() => setPanelOpen((open) => !open), []);
  useHeroShortcuts({
    manager: controller.manager,
    controls,
    preferences,
    panelOpen,
    onTogglePanel: togglePanel,
    focusWorld: () => {
      focusWorld();
    },
  });

  const secrets = testHooks?.secrets;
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
      close: () => setPanelOpen(false),
    }),
    [controller, controls, preferences, storeError],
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
    }),
    [controller, lang, now, panelOpen, panel, renderPanel],
  );
  return (
    <HeroesContext.Provider value={value}>{children}</HeroesContext.Provider>
  );
}

/**
 * Punto de montaje del panel Héroes (T8): va en el hueco `hud-right` de `GameLayout`. Pinta
 * `renderPanel` de `HeroesHost` mientras el panel está abierto; sin `HeroesHost` (modo réplica) o
 * sin `renderPanel`, nada.
 */
export function HeroesPanelSlot(): ReactElement | null {
  const value = useContext(HeroesContext);
  if (value === null || !value.panelOpen || value.renderPanel === undefined) {
    return null;
  }
  return <>{value.renderPanel(value.panel)}</>;
}

/** Estado del panel: abierto o cerrado y cómo cambiarlo (botón «Héroes» del banner, T8). */
export function useHeroesPanel(): {
  open: boolean;
  setOpen(open: boolean): void;
} {
  const { panelOpen, setPanelOpen } = useHeroesContext();
  return { open: panelOpen, setOpen: setPanelOpen };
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

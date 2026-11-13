/**
 * Montaje del audio real (sprint 30, T6a): `AudioManager` con Web Audio, ajustes del almacén
 * (`settings.audio` más `combat.turnStartSound`), registro de sesiones, Héroes y el `WorldView`
 * activo. Se llama una vez desde `main.tsx`; el `WorldView` lo crea `WorldHost`, que lo registra con
 * `setAudioWorldView`.
 */

import {
  type AudioIndex,
  type HeroesSnapshot,
  PRIMARY_SESSION_ID,
} from "@dc/game-core";
import { getSettings, subscribeSettings } from "@dc/ui";
import type { ActorAnimEvent } from "@dc/world";
import { useSyncExternalStore } from "react";

import { audioGate } from "../heroes/audioGate";
import type { SessionRegistry } from "../session/registry";
import {
  type AudioManager,
  type AudioStats,
  createAudioManager,
} from "./AudioManager";
import { type AudioBridge, createAudioBridge } from "./bridge";
import {
  setAudioSettingsSource,
  subscribeSettingsAudio,
} from "./settingsSource";
import type { AudioSettings } from "./types";
import { createWebAudioDeps } from "./webAudio";

/** Ajustes de audio vigentes a partir del almacén de ajustes. */
export function audioSettingsFromStore(): AudioSettings {
  const s = getSettings();
  return { ...s.audio, turnStartSound: s.combat.turnStartSound };
}

// ---- WorldView activo (lo registra WorldHost) ----

interface WorldViewLike {
  onActorAnimEvent(cb: (e: ActorAnimEvent) => void): () => void;
}

let currentView: WorldViewLike | null = null;
const animListeners = new Set<(e: ActorAnimEvent) => void>();
let offView: (() => void) | null = null;

function attachView(): void {
  offView?.();
  offView =
    currentView === null
      ? null
      : currentView.onActorAnimEvent((e) => {
          for (const cb of [...animListeners]) cb(e);
        });
}

/** `WorldHost` registra su vista al crearla y `null` al destruirla. */
export function setAudioWorldView(view: WorldViewLike | null): void {
  currentView = view;
  attachView();
}

const worldViewProxy: WorldViewLike = {
  onActorAnimEvent(cb) {
    animListeners.add(cb);
    return () => {
      animListeners.delete(cb);
    };
  },
};

// ---- Arranque ----

export interface StartAudioDeps {
  assetsBaseUrl: string;
  registry: SessionRegistry;
  /** Gestor de Héroes; `null` sin modo Héroes. */
  heroes: {
    snapshot(): HeroesSnapshot;
    on(event: "change", cb: () => void): () => void;
  } | null;
  win?: Pick<Window, "addEventListener" | "removeEventListener">;
  loadIndex?: (url: string) => Promise<AudioIndex>;
  createManager?: (index: AudioIndex) => AudioManager;
  warn?: (message: string) => void;
  /** Modo de pruebas: instala `window.__dcAudio` con `stats()` (como `__dcTest` y `__dcHeroes`). */
  test?: boolean;
  /**
   * Descargar la música (`<audio>` en streaming). Por defecto, salvo en modo de pruebas; la app
   * lo apaga también con el reloj fijo de las capturas (`DC_TEST_CLOCK`).
   */
  streamMusic?: boolean;
}

const NO_HEROES: HeroesSnapshot = {
  enabled: false,
  autoSwitch: false,
  locked: false,
  activeId: null,
  lastConsultedId: null,
  servingId: null,
  limit: 0,
  queue: [],
  notices: [],
  sessions: [],
};

declare global {
  interface Window {
    /** Solo en modo de pruebas (`NODE_ENV=test`): `AudioManager.stats()` para los e2e. */
    __dcAudio?: { stats(): AudioStats };
  }
}

// ---- AudioManager en marcha (lo lee la ventana «Opciones» para «Probar sonido») ----

let runningManager: AudioManager | null = null;
const managerListeners = new Set<() => void>();

function setRunningManager(manager: AudioManager | null): void {
  runningManager = manager;
  for (const cb of [...managerListeners]) cb();
}

function subscribeRunningManager(cb: () => void): () => void {
  managerListeners.add(cb);
  return () => {
    managerListeners.delete(cb);
  };
}

/** `AudioManager` arrancado por `startAudio`, o `null` sin salida de audio (o aún sin índice). */
export function getAudioManager(): AudioManager | null {
  return runningManager;
}

/** Igual que `getAudioManager`, como hook: se repinta cuando el audio arranca o se para. */
export function useAudioManager(): AudioManager | null {
  return useSyncExternalStore(
    subscribeRunningManager,
    getAudioManager,
    getAudioManager,
  );
}

/** Gestos que el navegador cuenta como activación del usuario. */
const UNLOCK_EVENTS = ["pointerdown", "touchend", "keydown"] as const;

/**
 * Sprint 55, T7: Safari de iOS no cuenta `pointerdown` táctil como activación para el
 * `AudioContext`; sí el `touchend`. Un `pointerdown` de dedo se salta y espera al `touchend`.
 */
export function isUnlockGesture(event: Event): boolean {
  return !(
    event.type === "pointerdown" &&
    (event as PointerEvent).pointerType === "touch"
  );
}

export interface RunningAudio {
  manager: AudioManager;
  bridge: AudioBridge;
  stop(): void;
}

/** Arranca el audio; `null` si el índice no se puede leer (la app sigue sin sonido). */
export async function startAudio(
  deps: StartAudioDeps,
): Promise<RunningAudio | null> {
  const warn = deps.warn ?? ((m: string) => console.warn(m));
  const win = deps.win ?? window;
  const loadIndex =
    deps.loadIndex ??
    (async (url: string) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`audio index ${res.status}`);
      return (await res.json()) as AudioIndex;
    });
  let index: AudioIndex;
  try {
    index = await loadIndex(`${deps.assetsBaseUrl}audio/index.json`);
  } catch (error) {
    warn(
      `audio: sin índice, la app queda en silencio (${error instanceof Error ? error.message : String(error)})`,
    );
    return null;
  }
  const manager =
    deps.createManager?.(index) ??
    createAudioManager({
      // En pruebas y capturas la música no se descarga (ver `WebAudioOptions.streamMusic`).
      ...createWebAudioDeps(undefined, {
        streamMusic: deps.streamMusic ?? deps.test !== true,
      }),
      index,
      // En el navegador los assets no van por un protocolo propio.
      baseUrl: `${deps.assetsBaseUrl}audio/`,
      settings: audioSettingsFromStore(),
      gate: audioGate,
    });

  setAudioSettingsSource({
    get: audioSettingsFromStore,
    subscribe: subscribeSettings,
  });
  const { registry, heroes } = deps;
  const bridge = createAudioBridge({
    audio: manager,
    subscribeSettingsAudio,
    getHeroesSnapshot: () => heroes?.snapshot() ?? NO_HEROES,
    subscribeHeroes: (cb) => heroes?.on("change", cb) ?? (() => undefined),
    worldView: worldViewProxy,
    sessions: {
      ids: () => registry.ids(),
      get: (id) => registry.get(id),
      subscribe: (cb) => registry.subscribe(cb),
      activeId: () => registry.active()?.id ?? PRIMARY_SESSION_ID,
    },
  });
  if (deps.test === true) {
    window.__dcAudio = { stats: () => manager.stats() };
  }
  const onFocus = (): void => manager.setFocused(true);
  const onBlur = (): void => manager.setFocused(false);
  win.addEventListener("focus", onFocus);
  win.addEventListener("blur", onBlur);
  // Sprint 39, T2: en el navegador el audio arranca con el primer clic o tecla (política de
  // reproducción automática). Basta uno: después la página ya tiene activación del usuario.
  const unlock = (event: Event): void => {
    if (!isUnlockGesture(event)) return;
    manager.unlock();
    for (const type of UNLOCK_EVENTS)
      win.removeEventListener(type, unlock, true);
  };
  for (const type of UNLOCK_EVENTS) win.addEventListener(type, unlock, true);
  setRunningManager(manager);
  return {
    manager,
    bridge,
    stop() {
      if (deps.test === true) delete window.__dcAudio;
      if (runningManager === manager) setRunningManager(null);
      win.removeEventListener("focus", onFocus);
      win.removeEventListener("blur", onBlur);
      for (const type of UNLOCK_EVENTS)
        win.removeEventListener(type, unlock, true);
      bridge.dispose();
      setAudioSettingsSource(null);
      manager.dispose();
    },
  };
}

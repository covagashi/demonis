/**
 * Enganche del `AudioManager` con el mundo, las sesiones, el gestor de Héroes y los ajustes
 * (sprint 30, T2). Todas las fuentes se inyectan: T6 las conecta a las reales.
 */

import {
  type HeroesSnapshot,
  NOOB_AREA_MUSIC_ID,
  PRIMARY_SESSION_ID,
  type SessionId,
  type SessionState,
  selectMapGrid,
} from "@dc/game-core";
import type { ActorAnimEvent } from "@dc/world";

import type { AudioManager } from "./AudioManager";
import type { AudioSettings } from "./types";

/** Una sesión tal como la ve el puente (`Session` de game-core la cumple). */
export interface BridgeSession {
  getState(): SessionState;
  subscribe(listener: () => void): () => void;
}

export interface BridgeSessions {
  ids(): string[];
  get(id: string): BridgeSession | undefined;
  /** Avisa al registrar o dar de baja sesiones. */
  subscribe(listener: () => void): () => void;
  /** Sesión activa cuando el modo Héroes está apagado. */
  activeId?(): string | null;
}

export interface AudioBridgeDeps {
  audio: Pick<
    AudioManager,
    "playSfx" | "playUi" | "setMap" | "setSessions" | "applySettings"
  >;
  /** Ajustes vigentes y suscripción a sus cambios (`settings.audio` más `combat.turnStartSound`). */
  subscribeSettingsAudio(cb: (audio: AudioSettings) => void): () => void;
  getHeroesSnapshot(): HeroesSnapshot;
  /** `HeroesManager.on("change", ...)`. */
  subscribeHeroes(cb: () => void): () => void;
  worldView: {
    onActorAnimEvent(cb: (e: ActorAnimEvent) => void): () => void;
  };
  sessions: BridgeSessions;
}

export interface AudioBridge {
  dispose(): void;
}

export function createAudioBridge(deps: AudioBridgeDeps): AudioBridge {
  const { audio, sessions } = deps;
  let turnStartSound = true;
  let activeId: SessionId = PRIMARY_SESSION_ID;
  const watched = new Map<
    string,
    { off: () => void; map: string; turnSerial: number }
  >();

  const currentActive = (): SessionId => {
    const snap = deps.getHeroesSnapshot();
    return snap.activeId ?? sessions.activeId?.() ?? PRIMARY_SESSION_ID;
  };

  const syncSessions = (): void => {
    activeId = currentActive();
    audio.setSessions({ primaryId: PRIMARY_SESSION_ID, activeId });
  };

  const onSessionState = (id: string, state: SessionState): void => {
    const entry = watched.get(id);
    if (entry === undefined) return;
    const map = selectMapGrid(state);
    // Con la bienvenida de `TB` abierta suena la música 129 (`Tutorial.as:53`, sprint 53 H75).
    const musicId =
      map === null
        ? 0
        : state.world.gameBegin === "welcome"
          ? NOOB_AREA_MUSIC_ID
          : map.musicId;
    const key = map === null ? "" : `${musicId}|${map.ambianceId}`;
    if (map !== null && key !== entry.map) {
      entry.map = key;
      audio.setMap(id, { musicId, ambianceId: map.ambianceId });
    }
    const fight = state.fight;
    const serial = fight?.turnSerial ?? 0;
    if (serial !== entry.turnSerial) {
      entry.turnSerial = serial;
      const own =
        fight?.turn != null &&
        state.character !== null &&
        fight.turn.actorId === state.character.id;
      if (own && turnStartSound) void audio.playUi("TURN_START");
    }
  };

  const syncWatched = (): void => {
    const ids = new Set(sessions.ids());
    for (const [id, entry] of watched) {
      if (!ids.has(id)) {
        entry.off();
        watched.delete(id);
      }
    }
    for (const id of ids) {
      if (watched.has(id)) continue;
      const session = sessions.get(id);
      if (session === undefined) continue;
      const initial = session.getState();
      watched.set(id, {
        off: session.subscribe(() => onSessionState(id, session.getState())),
        map: "",
        // El turno en curso al engancharse no cuenta como inicio.
        turnSerial: initial.fight?.turnSerial ?? 0,
      });
      onSessionState(id, initial);
    }
    syncSessions();
  };

  const offSettings = deps.subscribeSettingsAudio((next) => {
    turnStartSound = next.turnStartSound;
    audio.applySettings(next);
  });
  const offHeroes = deps.subscribeHeroes(syncSessions);
  const offRegistry = sessions.subscribe(syncWatched);
  const offWorld = deps.worldView.onActorAnimEvent((e) => {
    if (e.type !== "sound" || e.soundId === undefined) return;
    void audio.playSfx(activeId, e.soundId);
  });
  syncWatched();

  return {
    dispose() {
      offSettings();
      offHeroes();
      offRegistry();
      offWorld();
      for (const entry of watched.values()) entry.off();
      watched.clear();
    },
  };
}

/**
 * Motor de audio del sprint 30 (T2): dos buses (D §2.6, sprint 19 «Audio en dos buses»).
 *
 *   master ─┬─ musicBus  (music/100)     ← solo la sesión principal
 *           └─ fxBus ─┬─ sfx     (sfx/100)     ← solo la sesión activa
 *                     ├─ ambient (ambient/100) ← solo la sesión activa
 *                     └─ ui      (ui/100)      ← sin filtro de sesión
 *
 * Ganancia final de un efecto = master/100 × bus/100 × volume/100 (volume hasta 150: no se recorta
 * a 1). El resto de ganancias son nodos, así que el producto lo hace el grafo.
 */

import {
  type AudioIndex,
  type AudioMapState,
  type AudioBus as GateBus,
  nextAmbientNoise,
  PRIMARY_SESSION_ID,
  type ResolvedSound,
  resolveSound,
  type SelectedAmbiance,
  type SessionId,
  selectAmbiance,
  selectMusic,
} from "@dc/game-core";

import type {
  AudioClock,
  AudioContextLike,
  AudioNodeLike,
  AudioSettings,
  BufferSourceLike,
  GainNodeLike,
  MediaElementLike,
} from "./types";

export const AUDIO_LIMITS = {
  cacheBuffers: 64,
  maxVoices: 24,
  sameEffectMs: 50,
  musicFadeMs: 1500,
  ambianceFadeMs: 800,
} as const;

export interface AudioManagerDeps {
  context: AudioContextLike;
  /** Descarga y decodifica `url` (`dca://assets/audio/<file>`). */
  fetchBuffer(url: string): Promise<unknown>;
  createMediaElement(url: string): MediaElementLike;
  index: AudioIndex;
  settings: AudioSettings;
  /** `audioGate` del sprint 19. */
  gate(sessionId: SessionId, bus: GateBus): boolean;
  clock: AudioClock;
  /** Por defecto `Math.random`. */
  random?: () => number;
  /** Por defecto `dca://assets/audio/`. */
  baseUrl?: string;
}

export interface AudioStats {
  music: number | null;
  ambiance: number | null;
  voices: number;
  /** Peticiones de sonido que no se pudieron resolver (nombre o id sin fichero). */
  unknown: number;
  /** Efectos cortados por la puerta de sesión. */
  dropped: number;
  /** Efectos repetidos antes de 50 ms. */
  throttled: number;
  /** Voces cortadas por superar el límite. */
  cut: number;
  cachedBuffers: number;
  focused: boolean;
  /** Estado del `AudioContext` (sprint 39): `suspended` hasta el primer gesto en el navegador. */
  context: string;
  primaryId: SessionId;
  activeId: SessionId;
  /** Ganancia de cada nodo de bus (ya con silencios aplicados, sin el volumen del efecto). */
  gains: {
    master: number;
    music: number;
    fx: number;
    sfx: number;
    ambient: number;
    ui: number;
  };
}

export interface AudioManager {
  /** `true` si el efecto sonó. Nunca rechaza. */
  playSfx(sessionId: SessionId, nameOrId: string | number): Promise<boolean>;
  playUi(nameOrId: string | number): Promise<boolean>;
  setMap(sessionId: SessionId, map: AudioMapState): void;
  setSessions(ids: { primaryId: SessionId; activeId: SessionId }): void;
  applySettings(audio: AudioSettings): void;
  setFocused(focused: boolean): void;
  /**
   * Primer gesto del jugador (sprint 39, T2): el navegador no deja sonar nada hasta un clic o una
   * tecla. Reanuda el `AudioContext` y vuelve a pedir la música que ya tocaba en silencio.
   */
  unlock(): void;
  stats(): AudioStats;
  dispose(): void;
}

interface Voice {
  source: BufferSourceLike;
  gain: GainNodeLike;
  ended: boolean;
}

interface MusicTrack {
  id: number;
  element: MediaElementLike;
  gain: GainNodeLike;
  node: AudioNodeLike;
}

interface AmbianceTrack {
  id: number;
  gain: GainNodeLike;
  sources: BufferSourceLike[];
  noiseTimer: unknown;
  dead: boolean;
}

export function createAudioManager(deps: AudioManagerDeps): AudioManager {
  const { context, clock, index, gate } = deps;
  const random = deps.random ?? Math.random;
  const baseUrl = deps.baseUrl ?? "dca://assets/audio/";
  let settings = deps.settings;
  let focused = true;
  let primaryId: SessionId = PRIMARY_SESSION_ID;
  let activeId: SessionId = PRIMARY_SESSION_ID;
  const maps = new Map<SessionId, AudioMapState>();
  const counters = { unknown: 0, dropped: 0, throttled: 0, cut: 0 };
  let disposed = false;

  // Grafo
  const gainNode = (to: AudioNodeLike): GainNodeLike => {
    const g = context.createGain();
    g.connect(to);
    return g;
  };
  const master = gainNode(context.destination);
  const musicBus = gainNode(master);
  const fxBus = gainNode(master);
  const sfxBus = gainNode(fxBus);
  const ambientBus = gainNode(fxBus);
  const uiBus = gainNode(fxBus);

  const applyGains = (): void => {
    const silent = settings.muteWhenUnfocused && !focused;
    master.gain.value = silent ? 0 : settings.master / 100;
    musicBus.gain.value = settings.muteMusic ? 0 : settings.music / 100;
    fxBus.gain.value = settings.muteSounds ? 0 : 1;
    sfxBus.gain.value = settings.sfx / 100;
    ambientBus.gain.value = settings.ambient / 100;
    uiBus.gain.value = settings.ui / 100;
  };
  applyGains();

  const ramp = (g: GainNodeLike, to: number, ms: number): void => {
    const t = context.currentTime;
    const from = g.gain.value;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(from, t);
    g.gain.linearRampToValueAtTime(to, t + ms / 1000);
  };

  // Búferes: LRU de 64 con las cargas en vuelo compartidas.
  const cache = new Map<string, unknown>();
  const loading = new Map<string, Promise<unknown | null>>();
  const loadBuffer = (file: string): Promise<unknown | null> => {
    if (cache.has(file)) {
      const hit = cache.get(file);
      cache.delete(file);
      cache.set(file, hit);
      return Promise.resolve(hit);
    }
    const pending = loading.get(file);
    if (pending !== undefined) return pending;
    const p = deps.fetchBuffer(`${baseUrl}${file}`).then(
      (buf) => {
        loading.delete(file);
        cache.set(file, buf);
        while (cache.size > AUDIO_LIMITS.cacheBuffers) {
          const oldest = cache.keys().next().value as string;
          cache.delete(oldest);
        }
        return buf;
      },
      () => {
        loading.delete(file);
        return null;
      },
    );
    loading.set(file, p);
    return p;
  };

  // Efectos
  const voices: Voice[] = [];
  const lastPlayed = new Map<number, number>();

  const endVoice = (v: Voice): void => {
    if (v.ended) return;
    v.ended = true;
    const i = voices.indexOf(v);
    if (i >= 0) voices.splice(i, 1);
    v.source.disconnect();
    v.gain.disconnect();
  };

  const startVoice = (
    buffer: unknown,
    sound: ResolvedSound,
    bus: GainNodeLike,
  ): void => {
    while (voices.length >= AUDIO_LIMITS.maxVoices) {
      const oldest = voices[0] as Voice;
      counters.cut += 1;
      try {
        oldest.source.stop();
      } catch {
        // ya parada
      }
      endVoice(oldest);
    }
    const source = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = sound.volume / 100;
    source.buffer = buffer;
    source.loop = false;
    source.connect(gain);
    gain.connect(bus);
    const voice: Voice = { source, gain, ended: false };
    source.onended = () => endVoice(voice);
    voices.push(voice);
    source.start();
  };

  const play = async (
    nameOrId: string | number,
    bus: GainNodeLike,
  ): Promise<boolean> => {
    if (disposed) return false;
    const sound = resolveSound(nameOrId, index);
    if (sound === null) {
      counters.unknown += 1;
      return false;
    }
    const now = clock.now();
    const last = lastPlayed.get(sound.id);
    if (last !== undefined && now - last < AUDIO_LIMITS.sameEffectMs) {
      counters.throttled += 1;
      return false;
    }
    lastPlayed.set(sound.id, now);
    const buffer = await loadBuffer(sound.file);
    if (buffer === null || disposed) {
      if (buffer === null) counters.unknown += 1;
      return false;
    }
    startVoice(buffer, sound, bus);
    return true;
  };

  // Música
  let music: MusicTrack | null = null;
  const fadeTimers = new Set<unknown>();
  const later = (cb: () => void, ms: number): void => {
    const h = clock.setTimeout(() => {
      fadeTimers.delete(h);
      cb();
    }, ms);
    fadeTimers.add(h);
  };

  const stopMusicTrack = (track: MusicTrack): void => {
    track.element.pause();
    track.node.disconnect();
    track.gain.disconnect();
  };

  const startMusic = (sound: ResolvedSound): void => {
    if (music?.id === sound.id) return;
    const old = music;
    const element = deps.createMediaElement(`${baseUrl}${sound.file}`);
    element.loop = true;
    const node = context.createMediaElementSource(element as never);
    const gain = context.createGain();
    gain.gain.value = 0;
    node.connect(gain);
    gain.connect(musicBus);
    const track: MusicTrack = { id: sound.id, element, gain, node };
    music = track;
    void context.resume?.();
    element.play().catch(() => {
      // sin gesto o sin fichero: el estado sigue y el siguiente cambio reintenta
    });
    ramp(gain, sound.volume / 100, AUDIO_LIMITS.musicFadeMs);
    if (old !== null) {
      ramp(old.gain, 0, AUDIO_LIMITS.musicFadeMs);
      later(() => stopMusicTrack(old), AUDIO_LIMITS.musicFadeMs);
    }
  };

  // Ambiente
  let ambiance: AmbianceTrack | null = null;

  const retireAmbiance = (track: AmbianceTrack): void => {
    track.dead = true;
    clock.clearTimeout(track.noiseTimer);
    ramp(track.gain, 0, AUDIO_LIMITS.ambianceFadeMs);
    later(() => {
      for (const s of track.sources) {
        try {
          s.stop();
        } catch {
          // ya parada
        }
        s.disconnect();
      }
      track.gain.disconnect();
    }, AUDIO_LIMITS.ambianceFadeMs);
  };

  const scheduleNoise = (track: AmbianceTrack, amb: SelectedAmbiance): void => {
    if (track.dead) return;
    const next = nextAmbientNoise(amb, random, clock.now());
    if (next === null) return;
    track.noiseTimer = clock.setTimeout(
      () => {
        if (track.dead) return;
        if (gate(activeId, "ambient")) void play(next.effectId, ambientBus);
        else counters.dropped += 1;
        scheduleNoise(track, amb);
      },
      Math.max(0, next.at - clock.now()),
    );
  };

  const startAmbiance = (amb: SelectedAmbiance): void => {
    const track: AmbianceTrack = {
      id: amb.id,
      gain: gainNode(ambientBus),
      sources: [],
      noiseTimer: null,
      dead: false,
    };
    track.gain.gain.value = 0;
    ambiance = track;
    ramp(track.gain, 1, AUDIO_LIMITS.ambianceFadeMs);
    for (const effectId of amb.backgrounds) {
      const sound = resolveSound(effectId, index);
      if (sound === null) {
        counters.unknown += 1;
        continue;
      }
      void loadBuffer(sound.file).then((buffer) => {
        if (buffer === null || track.dead || disposed) return;
        const source = context.createBufferSource();
        const g = gainNode(track.gain);
        g.gain.value = sound.volume / 100;
        source.buffer = buffer;
        source.loop = true;
        source.connect(g);
        track.sources.push(source);
        source.start();
      });
    }
    scheduleNoise(track, amb);
  };

  /** El ambiente sigue al mapa de la sesión activa (si la puerta la deja). */
  const syncAmbiance = (): void => {
    const map = maps.get(activeId);
    const chosen =
      map !== undefined && gate(activeId, "ambient")
        ? selectAmbiance(map, index)
        : null;
    if (chosen === null) {
      if (ambiance !== null) {
        retireAmbiance(ambiance);
        ambiance = null;
      }
      return;
    }
    if (ambiance?.id === chosen.id) return;
    if (ambiance !== null) retireAmbiance(ambiance);
    startAmbiance(chosen);
  };

  const syncMusic = (): void => {
    const map = maps.get(primaryId);
    if (map === undefined || !gate(primaryId, "music")) return;
    const chosen = selectMusic(map, index);
    // Sin música en el mapa (id 0 o ajena al índice) se mantiene la que suena.
    if (chosen !== null) startMusic(chosen);
  };

  return {
    playSfx(sessionId, nameOrId) {
      if (!gate(sessionId, "sfx") || sessionId !== activeId) {
        counters.dropped += 1;
        return Promise.resolve(false);
      }
      return play(nameOrId, sfxBus);
    },
    playUi: (nameOrId) => play(nameOrId, uiBus),
    setMap(sessionId, map) {
      maps.set(sessionId, map);
      if (sessionId === primaryId) syncMusic();
      if (sessionId === activeId) syncAmbiance();
    },
    setSessions(ids) {
      primaryId = ids.primaryId;
      activeId = ids.activeId;
      syncMusic();
      syncAmbiance();
    },
    applySettings(audio) {
      settings = audio;
      applyGains();
    },
    setFocused(next) {
      focused = next;
      applyGains();
    },
    unlock() {
      if (disposed) return;
      void context.resume?.();
      music?.element.play().catch(() => {
        // sin fichero: el estado sigue
      });
    },
    stats() {
      return {
        music: music?.id ?? null,
        ambiance: ambiance?.id ?? null,
        voices: voices.length,
        ...counters,
        cachedBuffers: cache.size,
        focused,
        context: context.state ?? "unknown",
        primaryId,
        activeId,
        gains: {
          master: master.gain.value,
          music: musicBus.gain.value,
          fx: fxBus.gain.value,
          sfx: sfxBus.gain.value,
          ambient: ambientBus.gain.value,
          ui: uiBus.gain.value,
        },
      };
    },
    dispose() {
      disposed = true;
      for (const h of fadeTimers) clock.clearTimeout(h);
      fadeTimers.clear();
      if (music !== null) stopMusicTrack(music);
      music = null;
      if (ambiance !== null) {
        ambiance.dead = true;
        clock.clearTimeout(ambiance.noiseTimer);
        for (const s of ambiance.sources) {
          try {
            s.stop();
          } catch {
            // ya parada
          }
        }
      }
      ambiance = null;
      for (const v of [...voices]) {
        try {
          v.source.stop();
        } catch {
          // ya parada
        }
        endVoice(v);
      }
      master.disconnect();
    },
  };
}

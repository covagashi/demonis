/**
 * Ajustes de audio (`settings.audio` y `combat.turnStartSound` de `SettingsV1`, sprint 30).
 * T3 y T6 conectan el almacén real a esta forma.
 */
export interface AudioSettings {
  /** Porcentajes enteros de 0 a 100. */
  master: number;
  music: number;
  sfx: number;
  ambient: number;
  ui: number;
  muteMusic: boolean;
  muteSounds: boolean;
  muteWhenUnfocused: boolean;
  /** `combat.turnStartSound`: sonido `TURN_START` al empezar el turno propio. */
  turnStartSound: boolean;
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  master: 80,
  music: 60,
  sfx: 80,
  ambient: 60,
  ui: 70,
  muteMusic: false,
  muteSounds: false,
  muteWhenUnfocused: false,
  turnStartSound: true,
};

// ---------------------------------------------------------------------------------------------
// Costuras mínimas de Web Audio (el `AudioContext` real las cumple; los tests las falsean)
// ---------------------------------------------------------------------------------------------

export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, time: number): unknown;
  linearRampToValueAtTime(value: number, time: number): unknown;
  cancelScheduledValues(time: number): unknown;
}

export interface AudioNodeLike {
  connect(destination: AudioNodeLike): unknown;
  disconnect(): void;
}

export interface GainNodeLike extends AudioNodeLike {
  readonly gain: AudioParamLike;
}

export interface BufferSourceLike extends AudioNodeLike {
  buffer: unknown;
  loop: boolean;
  onended: (() => void) | null;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface AudioContextLike {
  readonly currentTime: number;
  /** `suspended`, `running` o `closed` (el falso de los tests no lo tiene). */
  readonly state?: string;
  readonly destination: AudioNodeLike;
  createGain(): GainNodeLike;
  createBufferSource(): BufferSourceLike;
  createMediaElementSource(element: never): AudioNodeLike;
  resume?(): Promise<void>;
}

/** Lo que el motor usa de un `HTMLAudioElement`. */
export interface MediaElementLike {
  loop: boolean;
  currentTime: number;
  play(): Promise<void>;
  pause(): void;
}

export interface AudioClock {
  /** Milisegundos monótonos. */
  now(): number;
  setTimeout(cb: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

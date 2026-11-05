/**
 * Fuente de los ajustes de audio, sustituible: hasta que T6 conecte el almacén real (T3) se
 * usan los valores por defecto. Misma idea que `setAudioGateSource` (sprint 19).
 */

import { type AudioSettings, DEFAULT_AUDIO_SETTINGS } from "./types";

export interface AudioSettingsSource {
  get(): AudioSettings;
  subscribe(cb: () => void): () => void;
}

const defaultSource: AudioSettingsSource = {
  get: () => DEFAULT_AUDIO_SETTINGS,
  subscribe: () => () => undefined,
};

let source: AudioSettingsSource = defaultSource;
const listeners = new Set<(audio: AudioSettings) => void>();
let offSource: (() => void) | null = null;

/** Sustituye la fuente (`null` vuelve a los valores por defecto) y avisa a los suscriptores. */
export function setAudioSettingsSource(next: AudioSettingsSource | null): void {
  offSource?.();
  source = next ?? defaultSource;
  offSource = source.subscribe(() => {
    for (const cb of [...listeners]) cb(source.get());
  });
  for (const cb of [...listeners]) cb(source.get());
}

/**
 * Cumple `AudioBridgeDeps.subscribeSettingsAudio`: llama a `cb` de inmediato con el valor
 * vigente y después en cada cambio.
 */
export function subscribeSettingsAudio(
  cb: (audio: AudioSettings) => void,
): () => void {
  listeners.add(cb);
  cb(source.get());
  return () => {
    listeners.delete(cb);
  };
}

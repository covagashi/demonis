import type { ResolvedSound } from "./sounds";
import type { AudioAmbiance, AudioIndex } from "./types";

/** Lo mínimo del mapa que decide música y ambiente (`MapState`, sprint 11). */
export interface AudioMapState {
  musicId: number;
  ambianceId: number;
}

/**
 * Música del mapa. `null` si `musicId` es 0 o no está en el índice: se mantiene la que suena
 * (lo decide el `AudioManager`).
 */
export function selectMusic(
  state: AudioMapState,
  index: AudioIndex,
): ResolvedSound | null {
  if (!(state.musicId > 0)) return null;
  const entry = Object.hasOwn(index.musics, String(state.musicId))
    ? index.musics[String(state.musicId)]
    : undefined;
  if (entry === undefined) return null;
  return { id: state.musicId, ...entry };
}

export interface SelectedAmbiance extends AudioAmbiance {
  id: number;
}

/** Ambiente del mapa; mismas reglas que `selectMusic`. */
export function selectAmbiance(
  state: AudioMapState,
  index: AudioIndex,
): SelectedAmbiance | null {
  if (!(state.ambianceId > 0)) return null;
  const entry = Object.hasOwn(index.ambiances, String(state.ambianceId))
    ? index.ambiances[String(state.ambianceId)]
    : undefined;
  if (entry === undefined) return null;
  return { id: state.ambianceId, ...entry };
}

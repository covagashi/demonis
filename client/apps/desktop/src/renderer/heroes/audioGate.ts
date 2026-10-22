import {
  type AudioBus,
  type HeroesSnapshot,
  routeAudio,
  type SessionId,
} from "@dc/game-core";

/** De dónde leer el snapshot vigente (el `HeroesManager`). */
export interface HeroesSnapshotSource {
  snapshot(): HeroesSnapshot;
}

let source: HeroesSnapshotSource | null = null;

/** Registra de dónde leer el snapshot actual (`HeroesHost`, T7). */
export function setAudioGateSource(next: HeroesSnapshotSource | null): void {
  source = next;
}

/**
 * Punto de enganche del audio: `true` si el sonido de `sessionId` en `bus` debe sonar. Sin fuente
 * registrada (modo Héroes sin montar) todo pasa. El `AudioManager` del sprint 30 lo usará de filtro.
 */
export function audioGate(sessionId: SessionId, bus: AudioBus): boolean {
  if (source === null) return true;
  return routeAudio({ sessionId, bus }, source.snapshot());
}

/**
 * Qué muestra el área del juego según el estado de la sesión activa (sprint 12, T7):
 * vacío (sin sesión), cargando (sesión sin rejilla), error (`GDM` completo que no se pudo
 * decodificar) o normal (mapa). Función pura sobre `SessionState`.
 */

import { type SessionState, selectWorldModel } from "@dc/game-core";

export type WorldStatus =
  | { kind: "empty" }
  | { kind: "loading" }
  | { kind: "error"; mapId: number; detail: string }
  | { kind: "ready" };

export function worldStatus(state: SessionState | null): WorldStatus {
  if (state === null || state.phase === "idle" || state.phase === "closed") {
    return { kind: "empty" };
  }
  const map = state.map;
  if (map !== null && map.error !== undefined) {
    return { kind: "error", mapId: map.id, detail: map.error };
  }
  return selectWorldModel(state).map === null
    ? { kind: "loading" }
    : { kind: "ready" };
}

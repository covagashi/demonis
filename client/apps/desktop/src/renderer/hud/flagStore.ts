/**
 * Bandera del minimapa por sesión (sprint 16, T6): el enlace de posición del chat (`[x,y]`) la
 * pone y el `Minimap` del banner la pinta. Es estado de interfaz, no de juego, así que no vive
 * en `SessionState`; se indexa por `sessionId` para que cada héroe (sprint 19) tenga la suya.
 */

import { useSyncExternalStore } from "react";

export interface MapFlag {
  x: number;
  y: number;
}

const flags = new Map<string, MapFlag>();
const listeners = new Set<() => void>();

export function setMapFlag(sessionId: string, flag: MapFlag | null): void {
  if (flag === null) flags.delete(sessionId);
  else flags.set(sessionId, flag);
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Bandera de la sesión; misma identidad mientras no cambie. */
export function useMapFlag(sessionId: string): MapFlag | null {
  const read = (): MapFlag | null => flags.get(sessionId) ?? null;
  return useSyncExternalStore(subscribe, read, read);
}

/**
 * Casilla que el mapa del mundo marca y centra al abrirse (sprint 29, T4): la pone el enlace de
 * posición del diario de misiones. Estado de interfaz por sesión; cada petición lleva un `nonce`
 * para que repetir la misma casilla vuelva a abrir y centrar el mapa.
 */

import { useSyncExternalStore } from "react";

export interface WorldMapPin {
  x: number;
  y: number;
  nonce: number;
}

const pins = new Map<string, WorldMapPin>();
const listeners = new Set<() => void>();
let nonce = 0;

export function setWorldMapPin(
  sessionId: string,
  at: { x: number; y: number } | null,
): void {
  if (at === null) pins.delete(sessionId);
  else pins.set(sessionId, { x: at.x, y: at.y, nonce: ++nonce });
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Casilla pendiente de la sesión; misma identidad mientras no cambie. */
export function useWorldMapPin(sessionId: string | null): WorldMapPin | null {
  const read = (): WorldMapPin | null =>
    sessionId === null ? null : (pins.get(sessionId) ?? null);
  return useSyncExternalStore(subscribe, read, read);
}

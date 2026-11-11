/**
 * Selector de orientación abierto (sprint 52, H51): la entrada «Cambiar su orientación» del menú
 * del personaje lo abre para su sesión y `DirectionLayer` lo pinta. Estado de interfaz, por sesión.
 */

import { useSyncExternalStore } from "react";

let openFor: string | null = null;
const listeners = new Set<() => void>();

export function setDirectionChooser(sessionId: string | null): void {
  if (openFor === sessionId) return;
  openFor = sessionId;
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Sesión con el selector abierto, o `null`. */
export function useDirectionChooser(): string | null {
  const read = (): string | null => openFor;
  return useSyncExternalStore(subscribe, read, read);
}

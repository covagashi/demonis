/**
 * Paneles del personaje abiertos (sprint 21): estado de interfaz, no de juego, así que no vive en
 * `SessionState`. Los botones del menú del banner (`MenuButtons`), los atajos y los propios paneles
 * lo comparten; el panel de cada sesión activa se pinta con los datos del héroe seleccionado.
 */

import type { PanelId } from "@dc/ui";
import { useSyncExternalStore } from "react";

const open = new Set<PanelId>();
const listeners = new Set<() => void>();
let snapshot: readonly PanelId[] = [];

function emit(): void {
  snapshot = [...open];
  for (const listener of [...listeners]) listener();
}

export function setPanelOpen(id: PanelId, value: boolean): void {
  if (open.has(id) === value) return;
  if (value) open.add(id);
  else open.delete(id);
  emit();
}

export function togglePanel(id: PanelId): void {
  setPanelOpen(id, !open.has(id));
}

export function isPanelOpen(id: PanelId): boolean {
  return open.has(id);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const read = (): readonly PanelId[] => snapshot;

/** Paneles abiertos; misma identidad mientras no cambie el conjunto. */
export function useOpenPanels(): readonly PanelId[] {
  return useSyncExternalStore(subscribe, read, read);
}

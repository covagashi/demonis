/**
 * Luchador cuya ficha está abierta en cada sesión (sprint 50, H42): la abre la línea de turnos
 * (`ActiveFightHud`) y la pinta `FighterInfoHost`. Estado de interfaz, como `resultStore.ts`.
 */

import { useSyncExternalStore } from "react";

let open: Readonly<Record<string, number>> = {};
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of [...listeners]) listener();
}

/** Abre la ficha de `fighterId`; si ya estaba abierta la de otro, la sustituye (`bForceLoad`). */
export function openFighterInfo(sessionId: string, fighterId: number): void {
  if (open[sessionId] === fighterId) return;
  open = { ...open, [sessionId]: fighterId };
  emit();
}

export function closeFighterInfo(sessionId: string): void {
  if (open[sessionId] === undefined) return;
  const { [sessionId]: _, ...rest } = open;
  open = rest;
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useFighterInfo(sessionId: string): number | null {
  const read = (): number | null => open[sessionId] ?? null;
  return useSyncExternalStore(subscribe, read, read);
}

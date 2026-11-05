/**
 * Estado del modo táctico por sesión (sprint 34, T3). Es estado de interfaz, no del juego: lo
 * enciende el botón de opciones de pelea o el atajo `toggleTactic`, y el render lo lee para llamar a
 * `WorldView.setTacticMode(on, colorful)` (T1/T2). Vuelve al mapa normal al acabar la pelea
 * (`ActiveFightHud` lo limpia en cuanto la sesión activa no está en pelea; `FightOptionsButton` se
 * desmonta con la pelea). Mismo patrón que `resultStore.ts`: almacén externo para
 * `useSyncExternalStore`.
 *
 * Pregunta 2 del sprint (recordar el modo entre peleas): cada pelea empieza con el mapa normal; no
 * se guarda como ajuste (`docs/decisions.md`, sprint 34).
 */

import { useSyncExternalStore } from "react";

let active: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

function set(next: ReadonlySet<string>): void {
  active = next;
  for (const listener of [...listeners]) listener();
}

export function isTacticMode(sessionId: string): boolean {
  return active.has(sessionId);
}

export function setTacticMode(sessionId: string, on: boolean): void {
  if (sessionId === "" || active.has(sessionId) === on) return;
  const next = new Set(active);
  if (on) next.add(sessionId);
  else next.delete(sessionId);
  set(next);
}

export function toggleTacticMode(sessionId: string): void {
  setTacticMode(sessionId, !isTacticMode(sessionId));
}

/** Vuelve la sesión al mapa normal (fin de pelea). */
export function resetTacticMode(sessionId: string): void {
  setTacticMode(sessionId, false);
}

/** Solo para tests. */
export function resetAllTacticModes(): void {
  if (active.size > 0) set(new Set());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function subscribeTacticMode(listener: () => void): () => void {
  return subscribe(listener);
}

export function useTacticMode(sessionId: string): boolean {
  const read = (): boolean => active.has(sessionId);
  return useSyncExternalStore(subscribe, read, read);
}

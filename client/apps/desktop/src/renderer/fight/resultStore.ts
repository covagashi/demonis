/**
 * Qué ventana de resultado de pelea hay abierta en cada sesión (sprint 18, T6). Es estado de
 * interfaz, no del juego: el `GE` lo abre (`FightResultHost`) y el enlace «Combate terminado» del
 * chat lo reabre. Mismo patrón que `fightSettings.ts`: almacén externo para `useSyncExternalStore`.
 */

import { useSyncExternalStore } from "react";

export type FightResultMode = "full" | "compact";

export interface FightResultPanel {
  open: boolean;
  mode: FightResultMode;
}

const CLOSED: FightResultPanel = { open: false, mode: "full" };

let panels: Readonly<Record<string, FightResultPanel>> = {};
const listeners = new Set<() => void>();

function set(sessionId: string, panel: FightResultPanel): void {
  panels = { ...panels, [sessionId]: panel };
  for (const listener of [...listeners]) listener();
}

/** Abre el resultado de la sesión en el modo dado (o cambia de modo si ya está abierto). */
export function openFightResult(
  sessionId: string,
  mode: FightResultMode,
): void {
  set(sessionId, { open: true, mode });
}

export function closeFightResult(sessionId: string): void {
  const current = panels[sessionId];
  if (current === undefined || !current.open) return;
  set(sessionId, { ...current, open: false });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useFightResultPanel(sessionId: string): FightResultPanel {
  const read = (): FightResultPanel => panels[sessionId] ?? CLOSED;
  return useSyncExternalStore(subscribe, read, read);
}

/** Solo para pruebas. */
export function resetFightResultPanels(): void {
  panels = {};
  for (const listener of [...listeners]) listener();
}

/**
 * Cierre en curso del taller de forjamagia (sprint 26, T7). `fmClose` deja `phase: "opening"` hasta
 * que llega el `EV`; ni `FmHost` ni `CraftHost` deben enseñar entonces el esqueleto de la ventana
 * moderna ni mandar otro `YFM|S`. Como el cierre puede empezar en cualquiera de las dos ventanas,
 * la sesión que se está cerrando vive aquí (estado de interfaz, no de juego).
 */

import type { Intent, IntentResult } from "@dc/game-core";
import { useSyncExternalStore } from "react";

let closing: string | null = null;
const listeners = new Set<() => void>();

function set(value: string | null): void {
  if (closing === value) return;
  closing = value;
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const read = (): string | null => closing;

/** Sesión cuyo taller se está cerrando (a la espera del `EV`), o `null`. */
export function useFmClosing(): string | null {
  return useSyncExternalStore(subscribe, read, read);
}

/** El `EV` borró el taller: se olvida el cierre. */
export function clearFmClosing(): void {
  set(null);
}

/** Manda `fmClose` marcando antes el cierre; si el reducer lo rechaza, lo desmarca. */
export function closeFmWorkshop(
  sessionId: string,
  send: (intent: Intent) => IntentResult,
): void {
  set(sessionId);
  if (!send({ type: "fmClose" }).ok) set(null);
}

/**
 * Medida del cambio de héroe (sprint 19, T7): cuántas veces `WorldHost` llamó a `showSession` y
 * cuánto tardó la última llamada (`performance.now()` alrededor de la llamada síncrona y hasta que
 * `sceneReady()` resuelve). Lo leen los tests y `window.__dcHeroes` en modo de pruebas.
 */

import type { SessionId } from "@dc/game-core";

export interface ShowSessionRecord {
  readonly sessionId: SessionId;
  /** Tiempo de la llamada síncrona a `showSession` (ms). */
  readonly ms: number;
  /** Hasta que la escena quedó lista (`sceneReady`), en ms; `null` mientras no resuelve. */
  readonly readyMs: number | null;
}

let total = 0;
let last: ShowSessionRecord | null = null;

export function recordShowSession(sessionId: SessionId, ms: number): number {
  total += 1;
  last = { sessionId, ms, readyMs: null };
  return total;
}

/** Completa el registro `n` (el que devolvió `recordShowSession`) con el tiempo hasta `sceneReady`. */
export function recordSceneReady(n: number, readyMs: number): void {
  if (n === total && last !== null) last = { ...last, readyMs };
}

export function showSessionStats(): {
  count: number;
  last: ShowSessionRecord | null;
} {
  return { count: total, last };
}

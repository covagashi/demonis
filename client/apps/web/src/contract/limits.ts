/**
 * Límites y lista blanca del `store` del puente (`DcBridge`, `./api.ts`). Los comparten el puente
 * del navegador (`../store.ts`, `../windowApi.ts`) y sus tests. Semántica en `docs/bridge.md`.
 */

import type { StoreKey } from "./api";

/** Lista blanca de claves de `store` (C2). */
export const STORE_KEYS: readonly StoreKey[] = Object.freeze([
  "settings",
  "heroes.roster",
  "heroes.controls",
  "heroes.preferences",
  "ui.layout",
  "demonis.achievements",
  "ui.movableBar",
] as const satisfies readonly StoreKey[]);

/** Tamaño máximo de `JSON.stringify(value)` en bytes UTF-8 para `store.set`. */
export const MAX_STORE_VALUE_BYTES = 1_048_576;
export const MAX_TITLE_LENGTH = 200;

export function isStoreKey(x: unknown): x is StoreKey {
  return typeof x === "string" && (STORE_KEYS as readonly string[]).includes(x);
}

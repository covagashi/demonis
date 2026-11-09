/**
 * Ventanas abiertas fuera de los botones de menú (sprint 27, T8): las que pide el menú «+» del
 * banner (`PlusMenu`), por el mismo `id` con el que la ventana se registra en `WindowManager`
 * (`"achievements"`, `"encyclopedia"`, `"prestige"`). Mismo patrón que `panelStore` (estado de interfaz, no de
 * juego): el host de cada ventana lee `useWindowOpen(id)` y la cierra con `setWindowOpen(id, false)`.
 */

import type { PlusWindowId } from "@dc/ui";
import { useSyncExternalStore } from "react";

export type AppWindowId =
  | PlusWindowId
  | "prestige"
  | "gladiatrool"
  | "options"
  | "fights";

const open = new Set<AppWindowId>();
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of [...listeners]) listener();
}

export function setWindowOpen(id: AppWindowId, value: boolean): void {
  if (open.has(id) === value) return;
  if (value) open.add(id);
  else open.delete(id);
  emit();
}

/** Abre la ventana (o la deja abierta si ya lo estaba). */
export function openWindow(id: AppWindowId): void {
  setWindowOpen(id, true);
}

export function toggleWindow(id: AppWindowId): void {
  setWindowOpen(id, !open.has(id));
}

export function isWindowOpen(id: AppWindowId): boolean {
  return open.has(id);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** `true` mientras la ventana `id` esté abierta. */
export function useWindowOpen(id: AppWindowId): boolean {
  const read = (): boolean => open.has(id);
  return useSyncExternalStore(subscribe, read, read);
}

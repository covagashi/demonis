/**
 * Ficha de objeto abierta (sprint 48, H48). Estado de interfaz, no de juego: cualquier rejilla
 * (inventario, banco, intercambio, mercadillo, chat) llama a `showItemSheet` con el clic derecho y
 * la app pinta una sola ficha (`ItemSheetWindow`). Abrir otra sustituye a la anterior, como el
 * `ItemViewer` del Flash (`loadUIComponent("ItemViewer", ...)`).
 */

import type { ItemEffect } from "@dc/game-core";
import { useSyncExternalStore } from "react";

export interface ItemSheetTarget {
  templateId: number;
  /** Efectos del ejemplar; sin ellos se enseñan los de la plantilla. */
  effects?: readonly ItemEffect[] | undefined;
  quantity?: number | undefined;
  /** Rareza (0 a 3) del ejemplar, si se conoce. */
  rarity?: number | undefined;
}

let current: { target: ItemSheetTarget; nonce: number } | null = null;
let nonce = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of [...listeners]) listener();
}

export function showItemSheet(target: ItemSheetTarget): void {
  nonce += 1;
  current = { target, nonce };
  emit();
}

export function closeItemSheet(): void {
  if (current === null) return;
  current = null;
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const read = () => current;

/** Ficha abierta; misma identidad mientras no cambie. */
export function useItemSheet(): {
  target: ItemSheetTarget;
  nonce: number;
} | null {
  return useSyncExternalStore(subscribe, read, read);
}

/**
 * «Elegir y soltar» (sprint 55, T4): lo que en el PC se arrastra (inventario a equipo, a la barra
 * rápida, al intercambio) se hace en táctil con dos toques: el primero elige el objeto (borde
 * naranja y destinos resaltados) y el segundo toca el destino. El modelo es puro; el almacén de
 * abajo guarda lo elegido para que lo vean todas las ventanas y la barra rápida.
 */

import { useSyncExternalStore } from "react";

/** Un objeto elegido: los mismos datos que viajarían en el arrastre (`ITEM_DRAG_TYPE`...). */
export interface Pick {
  type: string;
  data: string;
  /** La hoja se aparta para dejar tocar la barra rápida («A la barra»). */
  peek: boolean;
}

/** Lo que sabe una casilla al recibir un toque. */
export interface TapTarget {
  /** Datos de arrastre de la casilla (`dragData`); sin ellos no se puede elegir. */
  dragData?: string | undefined;
  type: string;
  /** La casilla acepta soltados (`onDrop`). */
  accepts: boolean;
}

export type TapOutcome =
  | { action: "pick"; pick: Pick }
  | { action: "clear" }
  | { action: "drop"; pick: Pick }
  | { action: "none" };

/**
 * Resultado de tocar una casilla: volver a tocar la elegida la suelta; si hay algo elegido y la
 * casilla acepta soltados, se suelta ahí; si la casilla tiene objeto, pasa a ser la elegida.
 */
export function resolveTap(
  current: Pick | null,
  target: TapTarget,
): TapOutcome {
  if (
    current !== null &&
    target.dragData !== undefined &&
    current.type === target.type &&
    current.data === target.dragData
  ) {
    return { action: "clear" };
  }
  if (current !== null && target.accepts) {
    return { action: "drop", pick: current };
  }
  if (target.dragData !== undefined) {
    return {
      action: "pick",
      pick: { type: target.type, data: target.dragData, peek: false },
    };
  }
  return { action: "none" };
}

let current: Pick | null = null;
const listeners = new Set<() => void>();

export function getPick(): Pick | null {
  return current;
}

export function setPick(next: Pick | null): void {
  if (next === current) return;
  current = next;
  for (const listener of [...listeners]) listener();
}

export function clearPick(): void {
  setPick(null);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Objeto elegido ahora (o `null`); el componente se vuelve a pintar al cambiar. */
export function usePick(): Pick | null {
  return useSyncExternalStore(subscribe, getPick, getPick);
}

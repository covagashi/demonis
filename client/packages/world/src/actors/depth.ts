/**
 * Hueco de profundidad de cada actor en su celda (sprint 13, T4). VERIFICADO-CLIENTE
 * `ank/battlefield/utils/SpriteDepthFinder.as:6-39`. Lógica pura, sin Pixi.
 */

import { spriteZIndex } from "../layers";

/** Huecos por celda (`k` de 0 a 99). */
const MAX_SLOTS = 100;

/**
 * Huecos `k` ocupados por celda. `acquire(cell)` devuelve el primer `k` libre en `0..99` y lo
 * marca; si están todos ocupados devuelve 100 sin marcarlo (el Flash invade la celda siguiente).
 * `release(cell, k)` lo libera (un `k` no ocupado no hace nada).
 */
export class DepthSlots {
  private readonly used = new Map<number, Set<number>>();

  acquire(cell: number): number {
    let slots = this.used.get(cell);
    if (slots === undefined) {
      slots = new Set();
      this.used.set(cell, slots);
    }
    for (let k = 0; k < MAX_SLOTS; k++) {
      if (!slots.has(k)) {
        slots.add(k);
        return k;
      }
    }
    return MAX_SLOTS;
  }

  release(cell: number, k: number): void {
    const slots = this.used.get(cell);
    if (slots === undefined) return;
    slots.delete(k);
    if (slots.size === 0) this.used.delete(cell);
  }
}

/** `cell * 100 + 30 + k` (= `spriteZIndex`). */
export function zIndexFor(cell: number, k: number): number {
  return spriteZIndex(cell, k);
}

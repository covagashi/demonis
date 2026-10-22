/**
 * Celda de destino de un seguidor según la formación (sprint 20, T7; diseño propio en
 * `docs/heroes-formations.md`). Firma congelada por T1 (`docs/heroes.md` §11). Determinista:
 * sin azar ni reloj.
 */

import type { FormationInput } from "./types";

/** Celda elegida, `anchor` si la ruta es salida, o `null` («Sin hueco libre»). */
export function formationTarget(_input: FormationInput): number | null {
  throw new Error("not implemented");
}

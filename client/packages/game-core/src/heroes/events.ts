/**
 * Eventos de héroe fuera de pelea (sprint 19, T3; D §2.4): `character`, `world`, `disconnect` y
 * `prestige`. Los de pelea los añade el sprint 20. Firma congelada por T1 (`docs/heroes.md`).
 */

import type { SessionState } from "../state/types";
import type { HeroEvent } from "./types";

/**
 * Pura, por sesión. `seq()` da la siguiente secuencia de esa sesión (estrictamente creciente,
 * I2); se llama una vez por evento devuelto.
 */
export function deriveHeroEvents(
  _prev: SessionState,
  _next: SessionState,
  _seq: () => number,
): HeroEvent[] {
  throw new Error("not implemented");
}

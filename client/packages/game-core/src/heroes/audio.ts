/**
 * Audio en dos buses (sprint 19, T6; D §2.6). Firma congelada por T1 (`docs/heroes.md`).
 */

import type { AudioRoute, HeroesSnapshot } from "./types";

/**
 * `true` si el sonido debe sonar: música solo de la principal (sigue al cambiar de vista);
 * efectos y ambiente solo de la sesión activa. Con el modo Héroes apagado, todo pasa.
 */
export function routeAudio(
  _route: AudioRoute,
  _snapshot: HeroesSnapshot,
): boolean {
  throw new Error("not implemented");
}

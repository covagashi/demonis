/**
 * Datos de la tarjeta de un héroe (sprint 19, T3). Firma congelada por T1 (`docs/heroes.md`).
 */

import type { SessionState } from "../state/types";
import type { HeroCard, HeroCardContext } from "./types";

/**
 * Vida de `selectDisplayedHp`, energía del bloque 6 de `As`, kamas del bloque 1, pods de `Ow`,
 * coordenadas de `MA.m[mapId]`, clase de `G[id].n` (o `modernClasses.ts`) y servidor de
 * `SR[id].n`. Lo que falte es `null`; nunca lanza.
 */
export function selectHeroCard(
  _state: SessionState,
  _ctx: HeroCardContext,
): HeroCard {
  throw new Error("not implemented");
}

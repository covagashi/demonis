/**
 * Eventos de pelea para `HeroesManager` y aviso en la ventana (sprint 20, T5). Firmas congeladas
 * por T1 (`docs/heroes.md` §11 y §12). Se encadena tras `deriveHeroEvents` con el mismo `seq`:
 * `turn-end` antes que `turn-start` y `fight-end` siempre el último.
 */

import type { SessionState } from "../state/types";
import type { HeroEvent, TurnAttention, TurnAttentionInput } from "./types";

export function deriveHeroFightEvents(
  _prev: SessionState,
  _next: SessionState,
  _seq: () => number,
): HeroEvent[] {
  throw new Error("not implemented");
}

/**
 * `turn-active` con la ventana sin foco: título «Te toca: <nombre> · Demonis» y parpadeo; al
 * recuperar el foco o con `turn-end`: «Demonis» sin parpadeo.
 */
export function turnAttention(_input: TurnAttentionInput): TurnAttention {
  throw new Error("not implemented");
}

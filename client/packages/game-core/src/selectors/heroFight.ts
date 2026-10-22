/**
 * Vista de pelea de una sesión para el modo Héroes (sprint 20, T1). La lee
 * `deriveHeroFightEvents` (T5) comparando `prev` y `next` de cada sesión; tabla de eventos en
 * `docs/heroes.md` §12.
 *
 * Sale de `FightState` (sprint 17): `turnSerial` sube en cada `GTS` aunque repita el actor
 * (`fight/reducer.ts`, `common/SocketManager.java:949-968`), `turn` queda en `null` con `GTF`
 * (`SocketManager.java:1128-1140`) y `controlledId` lo fija `AI`/`Aa` (`fight/control.ts`).
 */

import type { HeroFightView } from "../heroes/types";
import type { FightState } from "../state/fight";
import type { SessionState } from "../state/types";

/** Por `FightState`: mientras la pelea no cambie, la vista es el mismo objeto. */
const cache = new WeakMap<FightState, HeroFightView>();

/** `null` fuera de pelea o sin personaje. */
export function selectHeroFightView(state: SessionState): HeroFightView | null {
  const fight = state.fight;
  const character = state.character;
  if (fight === null || character === null) return null;
  const cached = cache.get(fight);
  if (cached !== undefined && cached.ownFighterId === character.id) {
    return cached;
  }
  const view: HeroFightView = Object.freeze({
    fightKey: fight.fightKey,
    phase: fight.phase,
    actorId: fight.turn?.actorId ?? null,
    turnSerial: fight.turnSerial,
    ownFighterId: character.id,
    controlledId: fight.controlledId,
    spectator: fight.spectator,
  });
  cache.set(fight, view);
  return view;
}

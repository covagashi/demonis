/**
 * Vida regenerada fuera de pelea (sprint 16 T3). `ILS<ms>` = +1 PV cada `<ms>` ms desde ese
 * momento (`02-game/src/client/Player.java:1722-1730,1820-1826`); `As` reinicia la base.
 */

import type { StatsState } from "../state/types";

/**
 * `min(pdvMax, pdvBase + floor((now - since) / msPerHp))`. Sin regeneración (o con un ritmo no
 * positivo) es la base. Nunca baja de la base aunque `now < since`.
 */
export function regeneratedHp(stats: StatsState, now: number): number {
  const { current, max } = stats.hp;
  const regen = stats.regen;
  if (regen === null || regen.msPerHp <= 0) return current;
  const gained = Math.floor(Math.max(0, now - regen.since) / regen.msPerHp);
  return Math.min(max, current + gained);
}

/**
 * Regla de subida de hechizos (sprint 21 T4). Fuente: `02-game/src/client/Player.java:boostSpell`
 * (coste = nivel actual, máximo 6, nivel mínimo del personaje del grado siguiente) y
 * `game/GameClient.java:boostSpell`.
 */

export const SPELL_MAX_LEVEL = 6;

export type SpellUpgradeCheck =
  | { ok: true; cost: number }
  | { ok: false; reason: "maxLevel" | "points" | "level" | "unknown" };

/**
 * `minLevelOf(n)` es el nivel mínimo del personaje del grado `n` (`lang.spells.S[id]["l" + n][18]`),
 * o `null` si el lang no lo tiene.
 */
export function canUpgrade(
  level: number,
  spellPoints: number,
  charLevel: number,
  minLevelOf: (level: number) => number | null,
): SpellUpgradeCheck {
  if (level >= SPELL_MAX_LEVEL) return { ok: false, reason: "maxLevel" };
  const min = minLevelOf(level + 1);
  if (min === null) return { ok: false, reason: "unknown" };
  if (spellPoints < level) return { ok: false, reason: "points" };
  if (min > charLevel) return { ok: false, reason: "level" };
  return { ok: true, cost: level };
}

/** Puntos que devuelve bajar de `level` a `level - 1` (`Player.downgradeSpell`): `level - 1`. */
export function downgradeRefund(level: number): number {
  return level - 1;
}

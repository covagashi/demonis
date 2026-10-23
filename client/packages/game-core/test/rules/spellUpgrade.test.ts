import { describe, expect, it } from "vitest";

import { canUpgrade, SPELL_MAX_LEVEL } from "../../src/rules/spellUpgrade";

/** `l<n>[18]` del hechizo 161: el nivel 6 pide personaje 101. */
const minLevelOf = (level: number): number | null =>
  ({ 2: 1, 3: 1, 4: 1, 5: 50, 6: 101 })[level] ?? null;

describe("spell upgrade", () => {
  it("blocks spell upgrade without points or level", () => {
    // Nivel 5 con 4 puntos: la subida cuesta 5.
    expect(canUpgrade(5, 4, 200, minLevelOf)).toEqual({
      ok: false,
      reason: "points",
    });
    // Nivel 6: ya está al máximo.
    expect(canUpgrade(SPELL_MAX_LEVEL, 99, 200, minLevelOf)).toEqual({
      ok: false,
      reason: "maxLevel",
    });
    // Puntos de sobra pero nivel de personaje insuficiente para el nivel 6.
    expect(canUpgrade(5, 9, 100, minLevelOf)).toEqual({
      ok: false,
      reason: "level",
    });
  });

  it("allows the upgrade with exactly the points and level", () => {
    expect(canUpgrade(5, 5, 101, minLevelOf)).toEqual({ ok: true, cost: 5 });
    expect(canUpgrade(1, 1, 1, minLevelOf)).toEqual({ ok: true, cost: 1 });
  });

  it("refuses an unknown next grade", () => {
    expect(canUpgrade(2, 9, 200, () => null)).toEqual({
      ok: false,
      reason: "unknown",
    });
  });
});

import { describe, expect, it } from "vitest";

import { boostTiersOf, previewBoost } from "../../src/rules/boostCost";

/** Feca (`lang.classes.G[1]`, verificado en el JSON es): `b15` (inteligencia) y `b12` (sabiduría). */
const FECA_INTELLIGENCE = [
  [0, 1],
  [100, 2],
  [200, 3],
  [300, 4],
  [400, 5],
] as const;
const FECA_WISDOM = [[0, 3]] as const;

describe("boost cost", () => {
  it("previews boost cost across tiers", () => {
    // Base 99 con 3 puntos: 1 (tramo 0) + 2 (base 100) + 2 (base 101) = 5.
    expect(previewBoost(FECA_INTELLIGENCE, 99, 3)).toEqual({
      capitalSpent: 5,
      pointsGained: 3,
    });
    // Sabiduría Feca: 3 de capital por punto.
    expect(previewBoost(FECA_WISDOM, 0, 1)).toEqual({
      capitalSpent: 3,
      pointsGained: 1,
    });
    // El tramo se recalcula tras cada punto: 199 -> 2, luego 200 -> 3.
    expect(previewBoost(FECA_INTELLIGENCE, 199, 2)).toEqual({
      capitalSpent: 5,
      pointsGained: 2,
    });
  });

  it("stops when the capital runs out, like the server", () => {
    expect(previewBoost(FECA_INTELLIGENCE, 99, 3, 3)).toEqual({
      capitalSpent: 3,
      pointsGained: 2,
    });
    expect(previewBoost(FECA_WISDOM, 0, 5, 2)).toEqual({
      capitalSpent: 0,
      pointsGained: 0,
    });
  });

  it("applies a gain larger than one and the default tier", () => {
    expect(previewBoost([[0, 2, 2]], 0, 2)).toEqual({
      capitalSpent: 2,
      pointsGained: 2,
    });
    expect(previewBoost([], 10, 3)).toEqual({
      capitalSpent: 3,
      pointsGained: 3,
    });
  });

  it("reads class tiers from lang and refuses classes without them", () => {
    const lang = {
      classes: {
        G: {
          "1": {
            b12: [[0, 3]],
            b15: [
              [0, 1],
              [100, 2],
            ],
          },
        },
      },
    };
    expect(boostTiersOf(lang, 1, 12)).toEqual([[0, 3]]);
    expect(boostTiersOf(lang, 1, 15)).toEqual([
      [0, 1],
      [100, 2],
    ]);
    expect(boostTiersOf(lang, 21, 12)).toBeNull();
    expect(boostTiersOf(lang, 1, 9)).toBeNull();
  });
});

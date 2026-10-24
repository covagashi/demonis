import type { ItemEffect } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import {
  diffEffects,
  type FmResultLike,
  historyEntryFromRefusal,
  historyEntryFromResult,
} from "../../src/fm/history";

const e = (id: number, p1?: number): ItemEffect =>
  p1 === undefined ? { id } : { id, p1 };

const obj = (guid: number, effects: ItemEffect[], puit: number) => ({
  guid,
  effects,
  puit,
});

describe("diffEffects", () => {
  it("diffEffects: plus three chance 11 to 14", () => {
    expect(diffEffects([e(123, 11)], [e(123, 14)])).toEqual([
      { effectId: 123, before: 11, after: 14 },
    ]);
  });

  it("diffEffects: EC lists every loss", () => {
    expect(
      diffEffects(
        [e(118, 20), e(123, 15), e(126, 10)],
        [e(118, 18), e(123, 14), e(126, 10)],
      ),
    ).toEqual([
      { effectId: 118, before: 20, after: 18 },
      { effectId: 123, before: 15, after: 14 },
    ]);
  });

  it("diffEffects: unchanged effects are omitted", () => {
    expect(diffEffects([e(118, 5)], [e(118, 5)])).toEqual([]);
  });

  it("diffEffects: new effect appears from zero", () => {
    expect(diffEffects([e(118, 5)], [e(118, 5), e(119, 2)])).toEqual([
      { effectId: 119, before: 0, after: 2 },
    ]);
  });

  it("diffEffects: vanished effect goes to zero", () => {
    expect(diffEffects([e(118, 5), e(119, 2)], [e(118, 5)])).toEqual([
      { effectId: 119, before: 2, after: 0 },
    ]);
  });

  it("diffEffects: weapon effects are excluded", () => {
    expect(diffEffects([e(97, 3), e(118, 1)], [e(97, 5), e(118, 2)])).toEqual([
      { effectId: 118, before: 1, after: 2 },
    ]);
  });

  it("diffEffects: repeated effects are summed", () => {
    expect(diffEffects([e(118, 3), e(118, 4)], [e(118, 3), e(118, 6)])).toEqual(
      [{ effectId: 118, before: 7, after: 9 }],
    );
  });

  it("diffEffects: order is before first then new", () => {
    expect(
      diffEffects([e(125, 1), e(118, 1)], [e(119, 1), e(118, 2), e(125, 2)]),
    ).toEqual([
      { effectId: 125, before: 1, after: 2 },
      { effectId: 118, before: 1, after: 2 },
      { effectId: 119, before: 0, after: 1 },
    ]);
  });

  it("diffEffects: effect without p1 counts as zero", () => {
    expect(diffEffects([e(118)], [e(118, 1)])).toEqual([
      { effectId: 118, before: 0, after: 1 },
    ]);
  });
});

describe("history entries", () => {
  const result: FmResultLike = {
    object: obj(900, [e(123, 14)], 40),
    before: obj(800, [e(123, 11)], 55),
    rune: 1525,
    effect: 123,
    outcome: "SC",
    source: "bank",
  };

  it("historyEntryFromResult builds an attempt entry", () => {
    expect(historyEntryFromResult(result, 1234)).toEqual({
      at: 1234,
      kind: "attempt",
      outcome: "SC",
      runeTemplate: 1525,
      source: "bank",
      deltas: [{ effectId: 123, before: 11, after: 14 }],
      puitBefore: 55,
      puitAfter: 40,
      objectGuid: 900,
    });
  });

  it("historyEntryFromRefusal builds a refused entry", () => {
    expect(
      historyEntryFromRefusal(
        "Rune épuisée dans l'inventaire et la banque.",
        99,
      ),
    ).toEqual({
      at: 99,
      kind: "refused",
      notice: "Rune épuisée dans l'inventaire et la banque.",
    });
  });
});

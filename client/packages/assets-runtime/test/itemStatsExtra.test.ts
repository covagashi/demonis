import type { LangData } from "@dc/game-core";
import { describe, expect, it } from "vitest";

import { mergeItemStatsExtra } from "../src/itemStatsExtra";

const LANG: LangData = {
  itemstats: { ISTA: { "2": "3b1#0#0#9" }, VERSION: 1 },
  items: { I: {} },
};

describe("mergeItemStatsExtra", () => {
  it("adds missing models and never overrides ISTA", () => {
    const merged = mergeItemStatsExtra(LANG, {
      "2": "otro",
      "1333": "2bc#0#0#0",
    });
    const stats = merged.itemstats as {
      ISTA: Record<string, string>;
      VERSION: number;
    };
    expect(stats.ISTA).toEqual({ "2": "3b1#0#0#9", "1333": "2bc#0#0#0" });
    expect(stats.VERSION).toBe(1);
    expect(merged.items).toBe(LANG.items);
    expect((LANG.itemstats as { ISTA: object }).ISTA).toEqual({
      "2": "3b1#0#0#9",
    });
  });

  it("returns the same lang without extra or without new models", () => {
    expect(mergeItemStatsExtra(LANG, null)).toBe(LANG);
    expect(mergeItemStatsExtra(LANG, { "2": "x" })).toBe(LANG);
  });

  it("creates ISTA when the family is missing", () => {
    const merged = mergeItemStatsExtra({}, { "5": "a#1#2" });
    expect(merged.itemstats).toEqual({ ISTA: { "5": "a#1#2" } });
  });
});

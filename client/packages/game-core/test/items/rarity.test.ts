import { describe, expect, it } from "vitest";

import {
  compareByRarity,
  rarityName,
  rarityStyle,
} from "../../src/items/rarity";

describe("rarity", () => {
  it("compareByRarity orders legendary first", () => {
    const items = [
      { id: "a", rarity: { tier: 0 } },
      { id: "b", rarity: { tier: 3 } },
      { id: "c", rarity: { tier: 1 } },
      { id: "d", rarity: { tier: 2 } },
    ];
    expect([...items].sort(compareByRarity).map((i) => i.id)).toEqual([
      "b",
      "d",
      "c",
      "a",
    ]);
    expect([3, 0, 2].sort(compareByRarity)).toEqual([3, 2, 0]);
  });

  it("rarityStyle maps tiers to tokens and clamps", () => {
    expect([0, 1, 2, 3].map(rarityStyle)).toEqual([
      "--c-rarity-common",
      "--c-rarity-rare",
      "--c-rarity-epic",
      "--c-rarity-legendary",
    ]);
    expect(rarityName(9)).toBe("legendary");
    expect(rarityName(-1)).toBe("common");
  });
});

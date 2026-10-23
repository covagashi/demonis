import { describe, expect, it } from "vitest";

import { reduce } from "../../src/reduce";
import { feed, worldState } from "../helpers";

const BLOCKS = [
  "6,0,0,0,6",
  "3,0,0,0,3",
  ...Array.from({ length: 40 }, () => "0,0,0,0,0"),
].join("|");
const AS = (capital: number, spellPoints: number) =>
  `As0,0,110|0|${capital}|${spellPoints}|0~0,0,1,0,0,0|50,50|10000,10000|7|100|${BLOCKS}|`;

describe("character reducers", () => {
  it("keeps the full As sheet in stats", () => {
    const s = feed(reduce, worldState(), [AS(5, 2)]);
    expect(s.stats).toMatchObject({
      capital: 5,
      spellPoints: 2,
      initiative: 7,
      prospecting: 100,
      ap: 6,
      mp: 3,
    });
    expect(s.stats?.effects[111]).toEqual({
      base: 6,
      equipment: 0,
      gifts: 0,
      buff: 0,
      total: 6,
    });
    expect(Object.keys(s.stats?.effects ?? {})).toHaveLength(42);
  });

  it("sets the level on AN and the spell level on SUK", () => {
    const s = feed(reduce, worldState(), ["SL141~1~2;", "AN12", "SUK141~2"]);
    expect(s.character?.level).toBe(12);
    expect(s.spells.byId.get(141)?.level).toBe(2);
    expect(s.spells.shortcuts.get(2)).toBe(141);
    // SUE solo cuenta el rechazo, para que el panel Hechizos avise (sprint 21 T7).
    const refused = feed(reduce, s, ["SUE", "SUE"]);
    expect(refused.spells.upgradeErrors).toBe(s.spells.upgradeErrors + 2);
    expect(refused.spells.byId).toEqual(s.spells.byId);
  });

  it("adds and removes spell boosts with SB", () => {
    let s = feed(reduce, worldState(), ["SB121;161;3", "SB124;161;2"]);
    expect([...(s.spells.boosts.get(161) ?? [])]).toEqual([
      [121, 3],
      [124, 2],
    ]);
    s = feed(reduce, s, ["SB121;161;0", "SB124;161;0"]);
    expect(s.spells.boosts.has(161)).toBe(false);
  });
});

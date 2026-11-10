import { describe, expect, it } from "vitest";

import { reduce } from "../../src/reduce";
import { feed, worldState } from "../helpers";

// Sprint 32 T4.1: lo mínimo que se guarda de `eL`, `ZS`, `al`, `YRC`, `GDD` y `EW`.
describe("world entry state", () => {
  it("stores known emotes, alignment and rune shield", () => {
    const s = feed(reduce, worldState(), [
      "eL3|0",
      "ZS2",
      "YRC1|base|true",
      "al|0;0|1;2",
    ]);
    expect(s.worldEntry.emotes).toEqual([1, 2]);
    expect(s.worldEntry.alignment).toBe(2);
    expect(s.worldEntry.runeShield).toEqual({
      colorMode: "base",
      enabled: true,
    });
  });

  it("al is parsed and ignored", () => {
    const before = worldState();
    const after = feed(reduce, before, ["al|0;0|1;2"]);
    expect(after.worldEntry).toEqual(before.worldEntry);
  });

  it("stores map capabilities and clears them on the next GDM", () => {
    let s = feed(reduce, worldState(), ["GDD777"]);
    expect(s.worldEntry.mapCapabilities).toBe(777);
    s = feed(reduce, s, ["GDM|9921|0706130000|"]);
    expect(s.worldEntry.mapCapabilities).toBeNull();
  });

  it("tracks public crafters per actor and clears them on map change", () => {
    let s = feed(reduce, worldState(), ["EW+38|", "EW+39|11;12"]);
    // `EW+<id>|` sin skills: sin herramienta o fuera del taller (Player.java:7397-7401).
    expect(s.worldEntry.publicCrafts.has(38)).toBe(false);
    expect(s.worldEntry.publicCrafts.get(39)).toEqual([11, 12]);
    s = feed(reduce, s, ["EW-38"]);
    expect(s.worldEntry.publicCrafts.has(38)).toBe(false);
    expect(s.worldEntry.publicCrafts.has(39)).toBe(true);
    s = feed(reduce, s, ["GDM|9921|0706130000|"]);
    expect(s.worldEntry.publicCrafts.size).toBe(0);
  });
});

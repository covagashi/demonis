import { describe, expect, it } from "vitest";

import { parseItemEffects, parseItemString } from "../../src/items/itemString";

describe("item string table (sprint 21 T2)", () => {
  it("parses item string with rarity field", () => {
    // `object/GameObject.java:867-874`: guid, plantilla y cantidad en hex; rareza decimal.
    const item = parseItemString("1a2b~9a5~1~2~76#c#0#0#0d0+0~100;");
    expect(item.guid).toBe(6699);
    expect(item.templateId).toBe(2469);
    expect(item.quantity).toBe(1);
    expect(item.position).toBe(2);
    expect(item.effects).toHaveLength(1);
    expect(item.effects[0]).toMatchObject({ id: 118, p1: 12 });
    expect(item.rarity).toEqual({ raw: 100, tier: 0 });
    expect(
      parseItemString("1a2b~9a5~1~2~76#c#0#0#0d0+0~101;").rarity.tier,
    ).toBe(1);
  });

  it("parses an unequipped object without effects as tier 0", () => {
    const item = parseItemString("ff~1~5~~~0;");
    expect(item.position).toBe(-1);
    expect(item.effects).toEqual([]);
    expect(item.quantity).toBe(5);
    expect(item.rarity.tier).toBe(0);
  });

  it("reads rarity 102 from the sixth field as tier 2", () => {
    expect(parseItemString("1~2~1~~~102;").rarity.tier).toBe(2);
  });

  it("strips f186 pseudo effect", () => {
    const item = parseItemString("1~2~1~2~76#c#0#0#0d0+0,f186#66#0#0#0d0+0;");
    expect(item.rarity.tier).toBe(2);
    expect(item.effects.map((e) => e.id)).toEqual([0x76]);
    expect(item.effects.some((e) => e.id === 0xf186)).toBe(false);
  });

  it("keeps the sixth field over f186 when both are present", () => {
    const item = parseItemString("1~2~1~2~f186#66#0#0#0d0+0~103;");
    expect(item.rarity.tier).toBe(3);
    expect(item.effects).toEqual([]);
  });

  it("parses a template effect with empty p2 and p3 as absent", () => {
    const [effect] = parseItemEffects("6f#1###0d0+1");
    expect(effect).toEqual({ id: 111, p1: 1, dice: "0d0+1" });
    expect(effect?.p2).toBeUndefined();
    expect(effect?.p3).toBeUndefined();
  });
});

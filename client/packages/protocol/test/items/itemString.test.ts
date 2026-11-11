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

  it("splits the living-object stats that the server glues without commas (sprint 53, H38)", () => {
    // `GameObject.java:1152-1166`: la rama de 970 a 975 no pone `isFirst` a falso, así que un
    // objeto sin otros efectos (el obvijevan de `ITEM 9255`) escribe 971 a 974 pegados.
    const glued = "3cb#0#0#13cc#0#0#13cd#0#0#13ce#0#0#1";
    const effects = parseItemEffects(glued);
    expect(effects.map((e) => [e.id, e.p3])).toEqual([
      [0x3cb, 1],
      [0x3cc, 1],
      [0x3cd, 1],
      [0x3ce, 1],
    ]);
    const item = parseItemString(`b58a7~2427~1~~${glued}~0;`);
    expect(item.guid).toBe(0xb58a7);
    expect(item.effects).toHaveLength(4);
    // Un valor de dos cifras y un 970 delante.
    expect(
      parseItemEffects("3ca#0#0#2a3cc#0#0#14").map((e) => [e.id, e.p3]),
    ).toEqual([
      [0x3ca, 0x2a],
      [0x3cc, 0x14],
    ]);
    // Lo que no es ese defecto sigue siendo un error.
    expect(() => parseItemEffects("76#1#2#3#4#5")).toThrow(/demasiados/);
  });
});

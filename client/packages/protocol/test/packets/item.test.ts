import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { parseItemList, parseItemString } from "../../src/items/itemString";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

describe("item string", () => {
  it("takes the rarity from f186 when the sixth field is missing", () => {
    const item = parseItemString("a~b~1~~f186#66#0#0#0d0+0");
    expect(item.rarity).toEqual({ raw: 0x66, tier: 2 });
    expect(item.effects).toEqual([]);
    expect(item.position).toBe(-1);
  });

  it("maps legacy rarity 0 to 5 to tier 0", () => {
    expect(parseItemString("a~b~1~~~3").rarity).toEqual({ raw: 3, tier: 0 });
  });

  it("ignores rune shield metadata after the rarity", () => {
    const item = parseItemString("a~b~1~~~100~RUI1:0:0:5:1:;");
    expect(item.rarity).toEqual({ raw: 100, tier: 0 });
  });

  it("parses a concatenated list and rejects a list without final semicolon", () => {
    expect(
      parseItemList("1~2~3~~~100;4~5~6~7~~101;").map((i) => i.guid),
    ).toEqual([1, 4]);
    expect(parseItemList("")).toEqual([]);
    expect(() => parseItemList("1~2~3~~~100")).toThrow();
  });

  it("parses OR guid as decimal and OAKO guid as hex", () => {
    const add = parse("OAKO83a0a~1d4~5~~6e#a#0#0#0d0+10~100;");
    expect(add).toMatchObject({
      kind: "item.add",
      item: { guid: 539146, templateId: 468, quantity: 5, position: -1 },
    });
    // La misma pila se retira con el guid en decimal.
    expect(parse("OR539146")).toEqual({ kind: "item.remove", guid: 539146 });
    expect(parse("OQ539148|8")).toEqual({
      kind: "item.quantity",
      guid: 539148,
      quantity: 8,
    });
    expect(parse("OM539150|")).toEqual({
      kind: "item.move",
      guid: 539150,
      position: -1,
    });
    expect(parse("OM539150|2")).toEqual({
      kind: "item.move",
      guid: 539150,
      position: 2,
    });
    expect(parse("OCO83a0a~1d4~7~~~100;")).toMatchObject({
      kind: "item.change",
      item: { guid: 539146, quantity: 7 },
    });
    expect(parse("ORx").kind).toBe("malformed");
  });

  // AS2 `dofus/aks/DataProcessor.as:578` y `Items.as:217-259`: tras `OAK` van bloques separados
  // por `*`, cada uno con su letra de tipo (`O` objetos separados por `;`, `G` se ignora).
  it("parses several OAKO objects and blocks", () => {
    const add = parse("OAKO1~10~1~~~100;2~11~3~~~100;*O3~12~2~~~101;*G5");
    expect(add).toMatchObject({ kind: "item.add", item: { guid: 1 } });
    if (add.kind !== "item.add") throw new Error("kind");
    expect(add.items.map((i) => i.guid)).toEqual([1, 2, 3]);
    expect(parse("OAKO").kind).toBe("malformed");
  });

  it("parses OAE OdE OT and OS", () => {
    expect(parse("OAEL")).toEqual({ kind: "item.addError", code: "L" });
    expect(parse("OdE")).toEqual({ kind: "item.deleteError" });
    expect(parse("OT")).toEqual({ kind: "item.tool", jobId: null });
    expect(parse("OT24")).toEqual({ kind: "item.tool", jobId: 24 });
    expect(parse("OS+6|1000;1001|76#2#0#0#0d0+2,7d#1#0#0#0d0+1")).toEqual({
      kind: "item.setBonus",
      setId: 6,
      active: true,
      templateIds: [1000, 1001],
      effects: "76#2#0#0#0d0+2,7d#1#0#0#0d0+1",
    });
    expect(parse("OS-6")).toMatchObject({
      kind: "item.setBonus",
      setId: 6,
      active: false,
    });
    expect(parse("OSx").kind).not.toBe("item.setBonus");
  });
});

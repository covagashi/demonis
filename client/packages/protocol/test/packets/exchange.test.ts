import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

describe("exchange packets", () => {
  it("parses the request and the confirmation", () => {
    expect(parse("ERK39|40|1")).toEqual({
      kind: "exchange.request",
      fromId: 39,
      toId: 40,
      type: 1,
    });
    expect(parse("ERE" + "O")).toEqual({
      kind: "exchange.requestError",
      code: "O",
    });
    expect(parse("ECK1")).toEqual({
      kind: "exchange.create",
      type: 1,
      data: null,
    });
    expect(parse("ECK0|123")).toEqual({
      kind: "exchange.create",
      type: 0,
      data: "123",
    });
  });

  it("parses local moves with decimal guids", () => {
    expect(parse("EMKO+539146|5|100")).toEqual({
      kind: "exchange.localMove",
      what: "item",
      op: "add",
      guid: 539146,
      quantity: 5,
      rarity: 100,
    });
    expect(parse("EMKO+539146|3")).toMatchObject({ op: "qty", quantity: 3 });
    expect(parse("EMKO-539146")).toMatchObject({ op: "remove", guid: 539146 });
    expect(parse("EMKG250")).toEqual({
      kind: "exchange.localMove",
      what: "kamas",
      kamas: 250,
    });
  });

  it("parses distant moves with effects", () => {
    expect(parse("EmKO+539146|5|468|6e#a#0#0#0d0+10|100")).toEqual({
      kind: "exchange.distantMove",
      what: "item",
      op: "add",
      guid: 539146,
      quantity: 5,
      templateId: 468,
      effects: [{ id: 0x6e, p1: 10, p2: 0, p3: 0, dice: "0d0+10" }],
      rarity: 100,
    });
    expect(parse("EmKO+539147|7|289||100")).toMatchObject({
      effects: [],
      rarity: 100,
    });
    expect(parse("EmKO-539147")).toMatchObject({ op: "remove" });
    expect(parse("EmKG9")).toMatchObject({ what: "kamas", kamas: 9 });
  });

  it("parses ready and leave", () => {
    expect(parse("EK139")).toEqual({
      kind: "exchange.ready",
      ready: true,
      playerId: 39,
    });
    expect(parse("EK040")).toMatchObject({ ready: false, playerId: 40 });
    expect(parse("EK1")).toMatchObject({ ready: true, playerId: null });
    expect(parse("EVa")).toEqual({ kind: "exchange.leave", done: true });
    expect(parse("EV")).toEqual({ kind: "exchange.leave", done: false });
    expect(parse("EK2").kind).toBe("malformed");
  });

  it("emits the exchange lines", () => {
    expect(out.exchange.request(1, 40)).toBe("ER1|40");
    expect(out.exchange.accept()).toBe("EA");
    expect(out.exchange.addItem(539146, 5)).toBe("EMO+539146|5");
    expect(out.exchange.removeItem(539146, 5)).toBe("EMO-539146|5");
    expect(out.exchange.ready()).toBe("EK");
    expect(out.exchange.leave()).toBe("EV");
    expect(() => out.exchange.addItem(1.5, 1)).toThrow(RangeError);
  });
});

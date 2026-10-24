import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string, exchangeType?: number): ServerPacket =>
  parseServer(
    line,
    exchangeType === undefined
      ? DEFAULT_PARSE_CONTEXT
      : { ...DEFAULT_PARSE_CONTEXT, exchangeType },
  );

describe("hdv exchange.create", () => {
  it("parses ECK11 and ECK10 into HdvInfo", () => {
    const buy = parse("ECK11|1,10,100;1,2,9;1.0;2000;400;-1;1500");
    expect(buy).toEqual({
      kind: "exchange.create",
      type: 11,
      data: "1,10,100;1,2,9;1.0;2000;400;-1;1500",
      hdv: {
        mode: "buy",
        lots: [1, 10, 100],
        types: [1, 2, 9],
        tax: 1,
        levelMax: 2000,
        maxAccountItems: 400,
        sellHours: 1500,
      },
    });
    expect(parse("ECK10|1,10,100;3;5.0;35;200;-1;720")).toMatchObject({
      hdv: { mode: "sell", types: [3], tax: 5, levelMax: 35 },
    });
  });

  it("keeps other ECK types without hdv", () => {
    expect(parse("ECK1|40")).toEqual({
      kind: "exchange.create",
      type: 1,
      data: "40",
    });
    expect(parse("ECK10|1,10,100;3;x;35;200;-1;720").kind).toBe("malformed");
  });
});

describe("hdv browsing packets", () => {
  it("parses EHl lines with empty lot prices", () => {
    expect(parse("EHl289|0;;5;;3902;289")).toEqual({
      kind: "exchange.hdvLines",
      templateId: 289,
      lines: [
        {
          lineId: 0,
          templateId: 289,
          effects: [],
          rarity: { raw: 0, tier: 0 },
          prices: [5, null, 3902],
        },
      ],
    });
    expect(parse("EHl1000|0;;83;;;1000")).toMatchObject({
      lines: [{ prices: [83, null, null] }],
    });
  });

  it("parses EHl with several lines and a bare EHl", () => {
    const packet = parse("EHl289|0;;5;;;289|1;;;10;;289");
    expect(packet).toMatchObject({
      templateId: 289,
      lines: [
        { lineId: 0, prices: [5, null, null] },
        { lineId: 1, prices: [null, 10, null] },
      ],
    });
    expect(parse("EHl")).toEqual({
      kind: "exchange.hdvLines",
      templateId: null,
      lines: [],
    });
    expect(parse("EHl289|0;;5;;3902").kind).toBe("malformed");
  });

  it("strips f186 from EHl effects", () => {
    const packet = parse(
      "EHl2475|0;76#2#0#0#0d0+2,77#1#0#0#0d0+1,f186#65#0#0#0d0+0;5642;;;2475",
    );
    expect(packet).toEqual({
      kind: "exchange.hdvLines",
      templateId: 2475,
      lines: [
        {
          lineId: 0,
          templateId: 2475,
          effects: [
            { id: 0x76, p1: 2, p2: 0, p3: 0, dice: "0d0+2" },
            { id: 0x77, p1: 1, p2: 0, p3: 0, dice: "0d0+1" },
          ],
          rarity: { raw: 101, tier: 1 },
          prices: [5642, null, null],
        },
      ],
    });
  });

  it("parses EHl of souls with the stone as last field", () => {
    const packet = parse("EHl121|0;274#5#0#79,274#5#0#33f;894385;;;10417");
    expect(packet).toMatchObject({
      templateId: 121,
      lines: [
        {
          lineId: 0,
          templateId: 10417,
          effects: [
            { id: 0x274, p1: 5, p2: 0, p3: 0x79 },
            { id: 0x274, p1: 5, p2: 0, p3: 0x33f },
          ],
          prices: [894385, null, null],
        },
      ],
    });
  });

  it("parses EHL, EHP, EHM and EHS", () => {
    expect(parse("EHL34|289;2018;2021")).toEqual({
      kind: "exchange.hdvTemplates",
      type: 34,
      templates: [289, 2018, 2021],
    });
    expect(parse("EHL999|")).toEqual({
      kind: "exchange.hdvTemplates",
      type: 999,
      templates: [],
    });
    expect(parse("EHP289|42")).toEqual({
      kind: "exchange.hdvPrice",
      templateId: 289,
      average: 42,
    });
    expect(parse("EHM-999999")).toEqual({
      kind: "exchange.hdvTemplateUpdate",
      op: "-",
      templateId: 999999,
    });
    expect(parse("EHSK")).toEqual({ kind: "exchange.hdvSearch", found: true });
    expect(parse("EHS")).toEqual({ kind: "exchange.hdvSearch", found: false });
    expect(parse("EHSX").kind).toBe("malformed");
  });

  it("parses EHm plus and minus", () => {
    expect(parse("EHm-7")).toEqual({
      kind: "exchange.hdvLineUpdate",
      op: "-",
      lineId: 7,
    });
    expect(parse("EHm+7|289||5||3902|289")).toEqual({
      kind: "exchange.hdvLineUpdate",
      op: "+",
      line: {
        lineId: 7,
        templateId: 289,
        effects: [],
        rarity: { raw: 0, tier: 0 },
        prices: [5, null, 3902],
      },
    });
    expect(parse("EHm+7|289||5||3902|290").kind).toBe("malformed");
    expect(parse("EHm*7").kind).toBe("malformed");
  });
});

describe("hdv sell mode packets", () => {
  it("parses EL offers only with exchange type 10", () => {
    expect(parse("EL", 10)).toEqual({ kind: "exchange.hdvOffers", offers: [] });
    expect(
      parse(
        "EL0;1;289;;1000;350|3;10;2475;76#1#0#0#0d0+1,f186#64#0#0#0d0+0;50000;350",
        10,
      ),
    ).toEqual({
      kind: "exchange.hdvOffers",
      offers: [
        {
          lineId: 0,
          lot: 1,
          templateId: 289,
          effects: [],
          rarity: { raw: 0, tier: 0 },
          price: 1000,
          hours: 350,
        },
        {
          lineId: 3,
          lot: 10,
          templateId: 2475,
          effects: [{ id: 0x76, p1: 1, p2: 0, p3: 0, dice: "0d0+1" }],
          rarity: { raw: 100, tier: 0 },
          price: 50000,
          hours: 350,
        },
      ],
    });
    // Con otro tipo, `EL` sigue siendo la lista cruda.
    expect(parse("EL0;1;289;;1000;350", 7)).toMatchObject({
      kind: "exchange.list",
      raw: "0;1;289;;1000;350",
    });
    expect(parse("EL0;7;289;;1000;350", 10).kind).toBe("malformed");
  });

  it("parses EmK plus and minus of the HDV", () => {
    expect(parse("EmK+0|100|289||100000|350")).toEqual({
      kind: "exchange.hdvOfferAdded",
      offer: {
        lineId: 0,
        lot: 100,
        templateId: 289,
        effects: [],
        rarity: { raw: 0, tier: 0 },
        price: 100000,
        hours: 350,
      },
    });
    expect(parse("EmK-12")).toEqual({
      kind: "exchange.hdvOfferRemoved",
      offerId: 12,
    });
    // `EmKO+` sigue siendo el intercambio entre jugadores.
    expect(parse("EmKO-12").kind).toBe("exchange.distantMove");
  });
});

describe("hdv Demonis packets", () => {
  it("parses YHV rows with encoded names", () => {
    expect(
      parse(
        "YHV|1|38|0|ok|1790495794103|1|289~Bl%C3%A9%20~1~5~1792819456798!2475~Anillo~2~900~1792819456999",
      ),
    ).toEqual({
      kind: "demonis.hdvHistory",
      reqId: 1,
      playerId: 38,
      page: 0,
      status: "ok",
      since: 1790495794103,
      more: true,
      rows: [
        {
          templateId: 289,
          name: "Blé ",
          quantity: 1,
          kamas: 5,
          at: 1792819456798,
        },
        {
          templateId: 2475,
          name: "Anillo",
          quantity: 2,
          kamas: 900,
          at: 1792819456999,
        },
      ],
    });
  });

  it("parses YHV without rows", () => {
    expect(parse("YHV|2|38|1|ok|1790495794103|0|")).toEqual({
      kind: "demonis.hdvHistory",
      reqId: 2,
      playerId: 38,
      page: 1,
      status: "ok",
      since: 1790495794103,
      more: false,
      rows: [],
    });
    expect(parse("YHV|4|38|0|busy")).toEqual({
      kind: "demonis.hdvHistory",
      reqId: 4,
      playerId: 38,
      page: 0,
      status: "busy",
    });
    expect(parse("YHV|4|38|0|unavailable")).toMatchObject({
      status: "unavailable",
    });
    expect(parse("YHV|4|38|0|nope").kind).toBe("malformed");
  });

  it("parses YHM market buckets", () => {
    expect(
      parse(
        "YHM|7|38|M|ok|1792214682164|1792819482164|1792800000000~1~5~1792819456798!1792886400000~3~40~1792890000000",
      ),
    ).toEqual({
      kind: "demonis.hdvMarket",
      reqId: 7,
      playerId: 38,
      mode: "M",
      status: "ok",
      since: 1792214682164,
      until: 1792819482164,
      buckets: [
        { start: 1792800000000, units: 1, kamas: 5, last: 1792819456798 },
        { start: 1792886400000, units: 3, kamas: 40, last: 1792890000000 },
      ],
    });
    expect(parse("YHM|9|38|M|ok|1792733084037|1792819484037|")).toMatchObject({
      buckets: [],
    });
    expect(parse("YHM|9|38|M|invalid")).toEqual({
      kind: "demonis.hdvMarket",
      reqId: 9,
      playerId: 38,
      mode: "M",
      status: "invalid",
    });
  });

  it("parses YHM sales totals", () => {
    expect(
      parse(
        "YHM|2|38|H|ok|1790495794103|0|289~Bl%C3%A9%20~1~5~1792819456798|1|1|5",
      ),
    ).toEqual({
      kind: "demonis.hdvMarket",
      reqId: 2,
      playerId: 38,
      mode: "H",
      status: "ok",
      since: 1790495794103,
      more: false,
      rows: [
        {
          templateId: 289,
          name: "Blé ",
          quantity: 1,
          kamas: 5,
          at: 1792819456798,
        },
      ],
      sales: 1,
      units: 1,
      kamas: 5,
    });
    expect(parse("YHM|4|38|H|ok|1790495794103|0||0|0|0")).toMatchObject({
      rows: [],
      sales: 0,
    });
    expect(parse("YHM|4|38|H|busy")).toMatchObject({
      mode: "H",
      status: "busy",
    });
    expect(parse("YHM|4|38|X|ok").kind).toBe("malformed");
  });

  it("parses YIS tiers and conditionals", () => {
    const packet = parse(
      "YIS|4|38|694|ok|166|166|0|0|2~76#14#0#0,77#14#0#0!6~70#a#0#0!7~!8~|3~80#1#0#0!6~6f#1#0#0",
    );
    expect(packet).toEqual({
      kind: "demonis.itemSet",
      reqId: 4,
      playerId: 38,
      templateId: 694,
      status: "ok",
      requestedSet: 166,
      effectiveSet: 166,
      active: 0,
      mixed: false,
      tiers: [
        {
          pieces: 2,
          effects: [
            { id: 0x76, p1: 0x14, p2: 0, p3: 0 },
            { id: 0x77, p1: 0x14, p2: 0, p3: 0 },
          ],
        },
        { pieces: 6, effects: [{ id: 0x70, p1: 10, p2: 0, p3: 0 }] },
        { pieces: 7, effects: [] },
        { pieces: 8, effects: [] },
      ],
      conditional: [
        { pieces: 3, effects: [{ id: 0x80, p1: 1, p2: 0, p3: 0 }] },
        { pieces: 6, effects: [{ id: 0x6f, p1: 1, p2: 0, p3: 0 }] },
      ],
    });
    expect(parse("YIS|1|38|2475|ok|5|5|1|1|2~76#a#0#0|")).toMatchObject({
      active: 1,
      mixed: true,
      conditional: [],
    });
  });

  it("parses YIS none and busy", () => {
    expect(parse("YIS|2|38|289|none")).toEqual({
      kind: "demonis.itemSet",
      reqId: 2,
      playerId: 38,
      templateId: 289,
      status: "none",
    });
    expect(parse("YIS|6|38|2475|busy")).toMatchObject({ status: "busy" });
    expect(parse("YIS|6|38|2475|missing")).toMatchObject({ status: "missing" });
    expect(parse("YIS|6|38|2475|zzz").kind).toBe("malformed");
  });
});

describe("hdv emitters", () => {
  it("emits the native HDV requests with lot sizes", () => {
    expect(out.hdv.open("buy")).toBe("ER11");
    expect(out.hdv.open("sell")).toBe("ER10");
    expect(out.hdv.types(34)).toBe("EHT34");
    expect(out.hdv.lines(289)).toBe("EHl289");
    expect(out.hdv.price(289)).toBe("EHP289");
    expect(out.hdv.buy(7, 1, 5)).toBe("EHB7|1|5");
    expect(out.hdv.buy(7, 10, 50)).toBe("EHB7|2|50");
    expect(out.hdv.buy(7, 100, 500)).toBe("EHB7|3|500");
    expect(out.hdv.search(34, 289)).toBe("EHS34|289");
    expect(out.hdv.sell(563729, 100, 100000)).toBe("EMO+563729|3|100000");
    expect(out.hdv.withdraw(0, 1)).toBe("EMO-0|1");
    expect(() => out.hdv.buy(7, 5, 5)).toThrow(RangeError);
    expect(() => out.hdv.buy(7, 1, 0)).toThrow(RangeError);
    expect(() => out.hdv.withdraw(0, 0)).toThrow(RangeError);
  });

  it("emits YHV, YHM and YIS", () => {
    expect(out.hdv.history(1, 0)).toBe("YHV|1|0");
    expect(() => out.hdv.history(1, 10001)).toThrow(RangeError);
    expect(out.hdv.sales(2, 0, 1, 0, "Blé")).toBe("YHM|2|H|0|1|0|Bl%C3%A9");
    expect(out.hdv.sales(2, 3, 30, 34, "a b|c")).toBe(
      "YHM|2|H|3|30|34|a%20b%7Cc",
    );
    expect(() => out.hdv.sales(2, 84, 30, 0, "")).toThrow(RangeError);
    expect(() => out.hdv.sales(2, 0, 5, 0, "")).toThrow(RangeError);
    expect(() => out.hdv.sales(2, 0, 30, 1001, "")).toThrow(RangeError);
    expect(() => out.hdv.sales(2, 0, 30, 0, "é".repeat(33))).toThrow(
      RangeError,
    );
    expect(out.hdv.market(6, 289, 7, 2)).toBe("YHM|6|M|289|7|2");
    expect(out.hdv.itemSet(5, 2475)).toBe("YIS|5|2475");
  });

  it("hdvMarket rejects source 3", () => {
    expect(() => out.hdv.market(17, 289, 30, 3)).toThrow(RangeError);
    expect(() => out.hdv.market(17, 289, 5, 2)).toThrow(RangeError);
  });
});

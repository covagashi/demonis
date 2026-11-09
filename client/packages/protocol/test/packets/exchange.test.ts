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

  it("parses a partial withdrawal seen by the other side", () => {
    // `EMO-` parcial: el otro recibe `EmKO+<guid>|<resto>|<plantilla>|<efectos>`, sin rareza
    // (entity/exchange/PlayerExchange.java:379,394,408).
    expect(parse("EmKO+546471|2|372|")).toEqual({
      kind: "exchange.distantMove",
      what: "item",
      op: "add",
      guid: 546471,
      quantity: 2,
      templateId: 372,
      effects: [],
      rarity: null,
    });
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

  // El nombre viene del sprint, pero la 1.8.102 real no termina en `|` ni trae precio
  // (`sprints/reports/sprint-22-t1.md`, formato 1): se prueba el formato real y, aparte, la
  // variante con `|` final y precio que describe la spec.
  it("parses npc shop EL with trailing pipe", () => {
    const shop = { ...DEFAULT_PARSE_CONTEXT, exchangeType: 0 };
    expect(parseServer("EL6857;6e#1#0#0#0d0+2|311;|6765;|", shop)).toEqual({
      kind: "exchange.list",
      exchangeType: 0,
      shop: [
        {
          templateId: 6857,
          effects: [{ id: 0x6e, p1: 1, p2: 0, p3: 0, dice: "0d0+2" }],
        },
        { templateId: 311, effects: [] },
        { templateId: 6765, effects: [] },
      ],
      storage: null,
      raw: null,
    });
    // Sin `|` final, como llega de verdad.
    expect(parseServer("EL6857;|311;", shop)).toMatchObject({
      shop: [{ templateId: 6857 }, { templateId: 311 }],
    });
    expect(parseServer("EL311;;25|", shop)).toMatchObject({
      shop: [{ templateId: 311, price: 25 }],
    });
    // Tienda vacía (Rachet).
    expect(parseServer("EL", shop)).toMatchObject({ shop: [] });
  });

  it("parses bank EL with double semicolon", () => {
    const bank = { ...DEFAULT_PARSE_CONTEXT, exchangeType: 5 };
    const packet = parseServer("ELO855e0~173~7~~~100;;G3000", bank);
    expect(packet).toMatchObject({
      kind: "exchange.list",
      exchangeType: 5,
      shop: null,
      raw: null,
      storage: {
        kamas: 3000,
        items: [
          {
            guid: 0x855e0,
            templateId: 0x173,
            quantity: 7,
            position: -1,
            rarity: { raw: 100, tier: 0 },
          },
        ],
      },
    });
    // Varias pilas sin kamas; banco vacío.
    expect(
      parseServer("ELO1~1~2~~~100;;O2~3~4~~6e#1#0#0#0d0+2~101;;", bank),
    ).toMatchObject({ storage: { kamas: 0 } });
    expect(parseServer("EL", bank)).toMatchObject({
      storage: { items: [], kamas: 0 },
    });
  });

  it("keeps EL raw for types without a parser yet", () => {
    expect(
      parseServer("EL1;2", { ...DEFAULT_PARSE_CONTEXT, exchangeType: 9 }),
    ).toMatchObject({ exchangeType: 9, shop: null, storage: null, raw: "1;2" });
    expect(parseServer("EL1;2", DEFAULT_PARSE_CONTEXT)).toMatchObject({
      exchangeType: null,
      raw: "1;2",
    });
  });

  it("parses EsK storage moves", () => {
    expect(parse("EsKO+546272|4|371|")).toMatchObject({
      kind: "exchange.storageMove",
      what: "item",
      op: "add",
      item: { guid: 546272, templateId: 371, quantity: 4, position: -1 },
    });
    expect(parse("EsKO-546271")).toEqual({
      kind: "exchange.storageMove",
      what: "item",
      op: "remove",
      guid: 546271,
    });
    expect(parse("EsKG3000")).toEqual({
      kind: "exchange.storageMove",
      what: "kamas",
      kamas: 3000,
    });
    expect(parse("EsKO+1|2").kind).toBe("malformed");
  });

  it("parses shop results", () => {
    expect(parse("EBK").kind).toBe("exchange.buyOk");
    expect(parse("EBE").kind).toBe("exchange.buyError");
    expect(parse("ESK").kind).toBe("exchange.sellOk");
    expect(parse("ESE").kind).toBe("exchange.sellError");
  });

  it("emits the shop and bank lines", () => {
    expect(out.exchange.request(0, -1)).toBe("ER0|-1");
    expect(out.exchange.buy(311, 5)).toBe("EB311|5");
    expect(out.exchange.sell(545970, 3)).toBe("ES545970|3");
    expect(out.exchange.removeItem(546272, 3)).toBe("EMO-546272|3");
    expect(out.exchange.kamas(5000)).toBe("EMG5000");
    expect(out.exchange.kamas(-2000)).toBe("EMG-2000");
  });
});

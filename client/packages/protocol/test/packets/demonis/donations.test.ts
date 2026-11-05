import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../../src/context";
import { parseServer, type ServerPacket } from "../../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

// Línea de `fixtures/golden/demonis/donations-shop.jsonl` (construida desde `Boutique.kt` y
// `docs/donaciones.md`, sin captura real: el servidor de donaciones es de Pippop).
const EY = "EY2475;;400|8956;;400|10207;6f#1#0#0#0d0+1,7d#a#0#0#0d0+10;1200|";

describe("EY (lista de la tienda de puntos)", () => {
  it("parses articles with and without effects and ignores the trailing pipe", () => {
    const p = parse(EY);
    if (p.kind !== "donations.shopList") throw new Error(p.kind);
    expect(p.entries).toHaveLength(3);
    expect(p.entries[0]).toEqual({
      templateId: 2475,
      effects: [],
      points: 400,
    });
    expect(p.entries[2]?.points).toBe(1200);
    expect(p.entries[2]?.effects).toEqual([
      { id: 0x6f, p1: 1, p2: 0, p3: 0, dice: "0d0+1" },
      { id: 0x7d, p1: 10, p2: 0, p3: 0, dice: "0d0+10" },
    ]);
  });

  it("accepts an empty shop", () => {
    expect(parse("EY")).toEqual({ kind: "donations.shopList", entries: [] });
  });

  it("rejects entries with a wrong number of fields", () => {
    expect(parse("EY2475;400|").kind).toBe("malformed");
    expect(parse("EY2475;;4x0|").kind).toBe("malformed");
  });

  it("does not confuse EY<digits> with EYP, EYD and EYC", () => {
    expect(parse("EY12;;5|").kind).toBe("donations.shopList");
    expect(parse("EYP5").kind).toBe("donations.balance");
    expect(parse("EYD5|5").kind).toBe("donations.received");
    expect(parse("EYCPIP-1|u").kind).toBe("donations.support");
    expect(parse("EYZ5").kind).toBe("malformed");
  });
});

describe("EYP (saldo)", () => {
  it("parses positive, zero and negative balances", () => {
    expect(parse("EYP350")).toEqual({
      kind: "donations.balance",
      balance: 350,
    });
    expect(parse("EYP0")).toEqual({ kind: "donations.balance", balance: 0 });
    expect(parse("EYP-50")).toEqual({
      kind: "donations.balance",
      balance: -50,
    });
  });

  it("rejects non-numeric balances", () => {
    expect(parse("EYP").kind).toBe("malformed");
    expect(parse("EYPabc").kind).toBe("malformed");
  });
});

describe("EYD (donación recibida)", () => {
  it("parses points and balance", () => {
    expect(parse("EYD500|850")).toEqual({
      kind: "donations.received",
      points: 500,
      balance: 850,
    });
  });

  it("rejects a wrong field count", () => {
    expect(parse("EYD500").kind).toBe("malformed");
    expect(parse("EYD1|2|3").kind).toBe("malformed");
  });
});

describe("EYC (código de apoyo)", () => {
  it("parses code and url", () => {
    expect(parse("EYCPIP-4K7QD|https://ko-fi.com/pippop")).toEqual({
      kind: "donations.support",
      code: "PIP-4K7QD",
      url: "https://ko-fi.com/pippop",
    });
  });

  it("rejects a missing url separator or empty code", () => {
    expect(parse("EYCPIP-4K7QD").kind).toBe("malformed");
    expect(parse("EYC|https://x").kind).toBe("malformed");
  });
});

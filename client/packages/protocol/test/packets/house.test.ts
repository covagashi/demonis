import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

describe("house packets", () => {
  it("parses hP with and without guild", () => {
    expect(parse("hP12|Dcuno;0")).toEqual({
      kind: "house.properties",
      houseId: 12,
      ownerPseudo: "Dcuno",
      forSale: false,
      guild: null,
    });
    // Sin dueño: `hP<id>|;0`.
    expect(parse("hP7|;1")).toEqual({
      kind: "house.properties",
      houseId: 7,
      ownerPseudo: null,
      forSale: true,
      guild: null,
    });
    expect(parse("hP12|Dcuno;0;Pippoptest;1,9y6tc,5,73")).toEqual({
      kind: "house.properties",
      houseId: 12,
      ownerPseudo: "Dcuno",
      forSale: false,
      guild: {
        name: "Pippoptest",
        emblem: {
          background: 1,
          backgroundColor: 16711680,
          symbol: 5,
          symbolColor: 255,
        },
      },
    });
    expect(parse("hP12|Dcuno").kind).toBe("malformed");
    expect(parse("hP12|Dcuno;2").kind).toBe("malformed");
    expect(parse("hP12|Dcuno;0;Gremio").kind).toBe("malformed");
    expect(parse("hPx|Dcuno;0").kind).toBe("malformed");
  });

  it("parses hL, hCK, hSK, hV and hG", () => {
    expect(parse("hL+|12;1;0;0")).toEqual({
      kind: "house.owned",
      houseId: 12,
      access: 1,
      forSale: false,
      price: 0,
    });
    expect(parse("hL+|12;1;1;500000")).toMatchObject({
      forSale: true,
      price: 500000,
    });
    expect(parse("hL+|12;1;0").kind).toBe("malformed");
    expect(parse("hCK12|1500000")).toEqual({
      kind: "house.saleDialog",
      houseId: 12,
      price: 1500000,
    });
    expect(parse("hSK12|2000000")).toEqual({
      kind: "house.saleSet",
      houseId: 12,
      price: 2000000,
    });
    expect(parse("hSK12").kind).toBe("malformed");
    expect(parse("hV")).toEqual({ kind: "house.close" });
    expect(parse("hG12")).toEqual({
      kind: "house.guild",
      houseId: 12,
      guild: null,
    });
    expect(parse("hG12;Pippoptest;1,9y6tc,5,73;29694")).toMatchObject({
      kind: "house.guild",
      houseId: 12,
      guild: { name: "Pippoptest", rights: 29694 },
    });
    expect(parse("hG12;Pippoptest").kind).toBe("malformed");
  });

  it("parses KCK modes", () => {
    expect(parse("KCK0|8")).toEqual({
      kind: "house.code",
      mode: "enter",
      digits: 8,
    });
    expect(parse("KCK1|8")).toEqual({
      kind: "house.code",
      mode: "set",
      digits: 8,
    });
    expect(parse("KCK2|8").kind).toBe("malformed");
    expect(parse("KCK0|x").kind).toBe("malformed");
    expect(parse("KCK0|0").kind).toBe("malformed");
    expect(parse("KKE")).toEqual({ kind: "house.code", wrong: true });
    expect(parse("KV")).toEqual({ kind: "house.code", close: true });
  });

  it("emits the client side", () => {
    expect(out.house.code("enter", "12345678")).toBe("KK0|12345678");
    expect(out.house.code("set", "00000001")).toBe("KK1|00000001");
    expect(() => out.house.code("enter", "12a")).toThrow();
    expect(out.house.closeCode()).toBe("KV");
    expect(out.house.buy(1500000)).toBe("hB1500000");
    expect(out.house.sell(2000000000)).toBe("hS2000000000");
    expect(out.house.closeDialog()).toBe("hV");
    expect(out.house.leave(38)).toBe("hQ38");
  });
});

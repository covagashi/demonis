import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

describe("char packets", () => {
  it("parses ALK", () => {
    expect(parse("ALK86400000|1|38;Dcuno;1;80;-1;-1;-1;,,,,;0;2;0")).toEqual({
      kind: "char.list",
      subscriptionMs: 86400000,
      count: 1,
      characters: [
        {
          id: 38,
          name: "Dcuno",
          level: 1,
          gfx: 80,
          colors: [-1, -1, -1],
          accessories: ["", "", "", "", ""],
          merchant: false,
          serverId: 2,
          dead: false,
          deathCount: null,
        },
      ],
    });
  });

  it("parses ALK with zero characters", () => {
    expect(parse("ALK86400000|0")).toEqual({
      kind: "char.list",
      subscriptionMs: 86400000,
      count: 0,
      characters: [],
    });
  });

  it("parses ALK with colors and accessories", () => {
    const p = parse(
      "ALK0|2|1;Ana;50;10;ff0000;1a;-1;2b,3c~16~7,4d~17~9,,5e;1;601;0" +
        "|2;Bea;3;11;-1;-1;-1;,,,,;0;601;0",
    );
    expect(p.kind).toBe("char.list");
    if (p.kind !== "char.list") return;
    expect(p.characters).toHaveLength(2);
    expect(p.characters[0]).toMatchObject({
      id: 1,
      colors: [0xff0000, 0x1a, -1],
      accessories: ["2b", "3c~16~7", "4d~17~9", "", "5e"],
      merchant: true,
      serverId: 601,
    });
  });

  it("parses ALK heroic dead entry", () => {
    const p = parse("ALK0|1|7;Caido;30;10;-1;-1;-1;,,,,;0;602;1;0");
    expect(p).toMatchObject({
      kind: "char.list",
      characters: [{ id: 7, dead: true, deathCount: 0 }],
    });
  });

  it("ALK is malformed with a wrong count or field number", () => {
    expect(parse("ALK0|2|1;Ana;1;10;-1;-1;-1;,,,,;0;1;0").kind).toBe(
      "malformed",
    );
    expect(parse("ALK0|1|1;Ana;1;10;-1;-1;-1;,,,,;0;1").kind).toBe("malformed");
    expect(parse("ALK0|1|1;Ana;1;10;-1;-1;-1;,,;0;1;0").kind).toBe("malformed");
  });

  it("parses AAK", () => {
    expect(parse("AAK")).toEqual({ kind: "char.created" });
  });

  it("parses AAE", () => {
    expect(parse("AAEa")).toEqual({ kind: "char.createError", code: "a" });
    expect(parse("AAEF")).toEqual({ kind: "char.createError", code: "F" });
    expect(parse("AAE").kind).toBe("malformed");
  });

  it("parses ADE", () => {
    expect(parse("ADE")).toEqual({ kind: "char.deleteError" });
  });

  it("parses ASK", () => {
    expect(parse("ASK|38|Dcuno|1|8|0|80|-1|-1|-1|")).toEqual({
      kind: "char.selected",
      id: 38,
      name: "Dcuno",
      level: 1,
      classId: 8,
      sex: 0,
      gfx: 80,
      colors: [-1, -1, -1],
      items: [],
    });
    expect(parse("ASK|38|Dcuno|1|-1|0|80|ff|a0|-1|")).toMatchObject({
      classId: -1,
      colors: [255, 160, -1],
    });
    expect(parse("ASK|38|Dcuno|1|8|0|80|-1|-1|").kind).toBe("malformed");
  });

  it("parses ASK items with empty position and rarity", () => {
    const p = parse(
      "ASK|38|Dcuno|1|8|0|80|-1|-1|-1|1a~7e~1~~7d#1#0#0#0d0+1~3;2b~29~a~8~3c#1#5#0#1d6+1;",
    );
    expect(p).toMatchObject({
      kind: "char.selected",
      items: [
        {
          guid: 26,
          templateId: 126,
          quantity: 1,
          position: -1,
          effects: "7d#1#0#0#0d0+1",
          rarity: 3,
        },
        {
          guid: 43,
          templateId: 41,
          quantity: 10,
          position: 8,
          effects: "3c#1#5#0#1d6+1",
          rarity: null,
        },
      ],
    });
    // Sin ; final, o con campos que no son hex: malformed.
    expect(parse("ASK|38|Dcuno|1|8|0|80|-1|-1|-1|1a~7e~1~~x").kind).toBe(
      "malformed",
    );
    expect(parse("ASK|38|Dcuno|1|8|0|80|-1|-1|-1|zz~7e~1~~x;").kind).toBe(
      "malformed",
    );
  });

  it("parses ASE", () => {
    expect(parse("ASE")).toEqual({ kind: "char.selectError" });
  });

  it("parses GCK", () => {
    expect(parse("GCK|1|Dcuno")).toEqual({
      kind: "char.gameCreated",
      mode: 1,
      name: "Dcuno",
    });
    expect(parse("GCK|1").kind).toBe("malformed");
  });
});

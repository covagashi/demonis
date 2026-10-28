import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

// Sprint 32, T4.3. `OC|` (SocketManager.java:113-118) lleva el mismo objeto que `OCO`; `Gf`
// (SocketManager.java:1904-1921) lleva `<id del luchador>|<celda>`.
describe("OC| and Gf packets", () => {
  it("OC| is an item.change with the same item as OCO", () => {
    const item = "7d0ed~27df~1~~325#7ea#3a0#39c~100;";
    const viaBar = parse(`OC|${item}`);
    expect(viaBar).toMatchObject({
      kind: "item.change",
      item: { guid: 0x7d0ed, quantity: 1 },
    });
    expect(viaBar).toEqual(parse(`OCO${item}`));
  });

  it("OC| without a valid object is malformed", () => {
    expect(parse("OC|").kind).toBe("malformed");
    expect(parse("OC|zz").kind).toBe("malformed");
  });

  it("parses Gf with a negative fighter id", () => {
    expect(parse("Gf-4|268")).toEqual({
      kind: "map.cellMark",
      fighterId: -4,
      cell: 268,
    });
    expect(parse("Gf12|300")).toEqual({
      kind: "map.cellMark",
      fighterId: 12,
      cell: 300,
    });
  });

  it("malformed Gf", () => {
    expect(parse("Gf12").kind).toBe("malformed");
    expect(parse("Gf12|x").kind).toBe("malformed");
    expect(parse("Gf|3").kind).toBe("malformed");
  });
});

import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

// Sprint 32, T4.2. Las líneas son reales (fixtures/scenarios/sprint20-fight-3.jsonl y
// fixtures/golden/{item,hud}/*.jsonl).
describe("map extras packets", () => {
  it("parses Gc+ with both sides", () => {
    expect(parse("Gc+38;4|38;329;0;-1|-7;314;1;-1")).toEqual({
      kind: "map.fightFlagAdd",
      fightId: 38,
      type: 4,
      sides: [
        { id: 38, cell: 329, teamType: 0, alignment: -1 },
        { id: -7, cell: 314, teamType: 1, alignment: -1 },
      ],
    });
  });

  it("Gc+ with a missing side is malformed", () => {
    expect(parse("Gc+38;4|38;329;0;-1").kind).toBe("malformed");
    expect(parse("Gc+38;4|38;329;0|-7;314;1;-1").kind).toBe("malformed");
  });

  it("parses Gc-", () => {
    expect(parse("Gc-38")).toEqual({
      kind: "map.fightFlagRemove",
      fightId: 38,
    });
    expect(parse("Gc-x").kind).toBe("malformed");
  });

  it("parses Gt add and remove, including monster teams", () => {
    expect(parse("Gt38|+38;Dcuno;9")).toEqual({
      kind: "map.fightTeam",
      teamId: 38,
      op: "add",
      member: { id: 38, name: "Dcuno", level: 9 },
    });
    expect(parse("Gt-7|+-1;31;2")).toMatchObject({
      teamId: -7,
      op: "add",
      member: { id: -1, name: "31", level: 2 },
    });
    expect(parse("Gt38|-39;Dcdos;2")).toMatchObject({ op: "remove" });
    expect(parse("Gt38|39;Dcdos;2").kind).toBe("malformed");
  });

  it("parses GDO ground and park objects", () => {
    expect(parse("GDO+299;289;0")).toEqual({
      kind: "map.groundObjects",
      op: "add",
      objects: [{ cell: 299, templateId: 289, mode: 0 }],
    });
    expect(parse("GDO+10;7033;1;100;5|20;7034;1;80;6")).toEqual({
      kind: "map.groundObjects",
      op: "add",
      objects: [
        { cell: 10, templateId: 7033, mode: 1, durability: [100, 5] },
        { cell: 20, templateId: 7034, mode: 1, durability: [80, 6] },
      ],
    });
    expect(parse("GDO-299;0;0")).toMatchObject({ op: "remove" });
    expect(parse("GDO299;289;0").kind).toBe("malformed");
    expect(parse("GDO+299;289").kind).toBe("malformed");
  });

  it("parses a park object without durability record", () => {
    // `GameMap.getObjects` escribe `<celda>;<plantilla>;1;` + `getObjDurable(celda)`, que es ""
    // si la celda no está en `objDurab` (se cargan por separado, `MountPark.java:49-89`).
    expect(parse("GDO+10;7033;1;|20;7034;1;80;6")).toEqual({
      kind: "map.groundObjects",
      op: "add",
      objects: [
        { cell: 10, templateId: 7033, mode: 1 },
        { cell: 20, templateId: 7034, mode: 1, durability: [80, 6] },
      ],
    });
    expect(parse("GDO+10;7033;1;5").kind).toBe("malformed");
  });

  it("parses Oa with empty and filled accessories", () => {
    expect(parse("Oa38|,,,,")).toEqual({
      kind: "actor.accessories",
      id: 38,
      accessories: [null, null, null, null, null],
    });
    expect(parse("Oa39|1a2,,3b~16~2,,")).toMatchObject({
      id: 39,
      accessories: [
        { templateId: 0x1a2, type: null, frame: null },
        null,
        { templateId: 0x3b, type: 16, frame: 1 },
        null,
        null,
      ],
    });
    expect(parse("Oa38").kind).toBe("malformed");
  });

  it("parses eUK", () => {
    expect(parse("eUK38|1")).toEqual({ kind: "actor.emote", id: 38, emote: 1 });
    expect(parse("eUK38").kind).toBe("malformed");
  });
});

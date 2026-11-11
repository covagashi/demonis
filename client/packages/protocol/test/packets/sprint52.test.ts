import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseServer } from "../../src/registry";

describe("sprint 52: minijuego del PNJ de pago (H17)", () => {
  it("parses TC<id>|<version> (other/Action.java:1283-1287)", () => {
    expect(parseServer("TC30|7001010000", DEFAULT_PARSE_CONTEXT)).toEqual({
      kind: "tutorial.create",
      key: "30_7001010000",
      id: 30,
    });
    expect(parseServer("TC30", DEFAULT_PARSE_CONTEXT).kind).toBe("malformed");
    expect(parseServer("TC30|x", DEFAULT_PARSE_CONTEXT).kind).toBe("malformed");
  });

  it("emits TV<list>[|<cell>|<dir>] (dofus/aks/Tutorial.as:15-30)", () => {
    expect(out.basic.tutorialEnd(0, 213, 7)).toBe("TV0|213|7");
    expect(out.basic.tutorialEnd(1)).toBe("TV1");
    expect(() => out.basic.tutorialEnd(10)).toThrow(RangeError);
    expect(() => out.basic.tutorialEnd(1, 1.5, 2)).toThrow(RangeError);
  });
});

describe("sprint 52: acciones menores (T4, H51)", () => {
  it("parses GDE|<cell>;<frame>[|...] (SocketManager.java:700-711)", () => {
    expect(parseServer("GDE|212;4", DEFAULT_PARSE_CONTEXT)).toEqual({
      kind: "map.externalFrames",
      entries: [{ cell: 212, frame: 4 }],
    });
    expect(parseServer("GDE|1;4|2;1", DEFAULT_PARSE_CONTEXT)).toMatchObject({
      entries: [
        { cell: 1, frame: 4 },
        { cell: 2, frame: 1 },
      ],
    });
    // `GDF` sigue siendo su propio paquete.
    expect(parseServer("GDF|12;1", DEFAULT_PARSE_CONTEXT).kind).toBe(
      "map.objectFrames",
    );
  });

  it("parses AC<class> (SocketManager.java:2935-2938)", () => {
    expect(parseServer("AC8", DEFAULT_PARSE_CONTEXT)).toEqual({
      kind: "char.classChanged",
      classId: 8,
    });
  });

  it("emits eD, GF, GA618, GA619 and AR", () => {
    expect(out.basic.direction(7)).toBe("eD7");
    expect(() => out.basic.direction(8)).toThrow(RangeError);
    expect(out.basic.freeSoul()).toBe("GF");
    expect(out.basic.acceptMarriage(38)).toBe("GA61838");
    expect(out.basic.refuseMarriage(38)).toBe("GA61938");
    expect(out.game.resetCharacter(38)).toBe("AR38");
  });
});

describe("sprint 53: bienvenida tras crear personaje (H75)", () => {
  it("parses TB (common/SocketManager.java:2677-2679)", () => {
    expect(parseServer("TB", DEFAULT_PARSE_CONTEXT)).toEqual({
      kind: "tutorial.gameBegin",
    });
    expect(parseServer("TB1", DEFAULT_PARSE_CONTEXT).kind).toBe("malformed");
  });

  it("emits GA034<id> (dofus/aks/GameActions.as:21-25)", () => {
    expect(out.basic.signQuest(61)).toBe("GA03461");
    expect(() => out.basic.signQuest(0)).toThrow(RangeError);
    expect(() => out.basic.signQuest(1.5)).toThrow(RangeError);
  });
});

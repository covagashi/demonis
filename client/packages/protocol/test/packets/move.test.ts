import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

describe("move packets", () => {
  it("parses GA move broadcast", () => {
    expect(parse("GA3;1;12345;agqdgSchj")).toEqual({
      kind: "move.action",
      gaId: 3,
      type: 1,
      actorId: 12345,
      params: "agqdgSchj",
    });
  });

  it("parses GA reject", () => {
    expect(parse("GA;0")).toEqual({
      kind: "move.action",
      gaId: null,
      type: 0,
      actorId: null,
      params: "",
    });
  });

  it("parses GA map change", () => {
    expect(parse("GA;2;12345;")).toEqual({
      kind: "move.action",
      gaId: null,
      type: 2,
      actorId: 12345,
      params: "",
    });
  });

  it("parses GA 501 params", () => {
    expect(parse("GA7;501;12345;230,3000,9")).toEqual({
      kind: "move.action",
      gaId: 7,
      type: 501,
      actorId: 12345,
      params: "230,3000,9",
    });
    expect(parse("GA;129;12345;12345,-3")).toMatchObject({
      type: 129,
      params: "12345,-3",
    });
    expect(parse("GA9;1;5;a;b;c")).toMatchObject({ params: "a;b;c" });
  });

  it("parses GA fight with id 0", () => {
    expect(parse("GA0;1;-1;aabcde")).toEqual({
      kind: "move.action",
      gaId: 0,
      type: 1,
      actorId: -1,
      params: "aabcde",
    });
  });

  it("flags a malformed GA", () => {
    expect(parse("GAx;1;1;").kind).toBe("malformed");
    expect(parse("GA3").kind).toBe("malformed");
    expect(parse("GA3;x;1").kind).toBe("malformed");
  });

  it("emits GA001 GKK GKE GA500 YAC YAM YHQE1", () => {
    expect(out.move.request("dgSchj")).toBe("GA001dgSchj");
    expect(out.move.ack(3)).toBe("GKK3");
    expect(out.move.cancel(3, 156)).toBe("GKE3|156");
    expect(out.move.cancel(3, 0)).toBe("GKE3|0");
    expect(() => out.move.cancel(3, -1)).toThrow(RangeError);
    expect(() => out.move.cancel(3, 1.5)).toThrow(RangeError);
    expect(out.move.useObject(297, 44)).toBe("GA500297;44");
    expect(out.demonis.cancelAutopilot()).toBe("YAC");
    expect(out.demonis.attackGroup(-3)).toBe("YAM|-3");
    expect(out.demonis.heroesEnable()).toBe("YHQE1");
  });
});

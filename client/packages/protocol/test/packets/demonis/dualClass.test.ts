import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../../src/context";
import { out } from "../../../src/emit/index";
import { parseServer, type ServerPacket } from "../../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

// Líneas reales de `fixtures/golden/demonis/dualclass-choose-remove.jsonl` (Dcuno, clase 8).
const NONE = "YDC|8|0|1,2,3,4,5,6,7,9,10,11,12,21,22,23,24,25,26,27";
const CHOSEN = "YDC|8|22|1,2,3,4,5,6,7,9,10,11,12,21,22,23,24,25,26,27";

describe("YDC parser", () => {
  it("parses YDC without secondary class", () => {
    expect(parse(NONE)).toEqual({
      kind: "demonis.dualClass",
      primary: 8,
      secondary: 0,
      allowed: [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 21, 22, 23, 24, 25, 26, 27],
    });
  });

  it("parses YDC with secondary class", () => {
    const p = parse(CHOSEN);
    if (p.kind !== "demonis.dualClass") throw new Error(p.kind);
    expect(p.primary).toBe(8);
    expect(p.secondary).toBe(22);
    expect(p.allowed).toHaveLength(18);
  });

  it("parses YDC with empty allowed list", () => {
    expect(parse("YDC|9|0|")).toEqual({
      kind: "demonis.dualClass",
      primary: 9,
      secondary: 0,
      allowed: [],
    });
  });

  it("rejects malformed YDC", () => {
    expect(parse("YDC|9|0").kind).toBe("malformed");
    expect(parse("YDC|9|x|1,2").kind).toBe("malformed");
    expect(parse("YDC|9|0|1,,2").kind).toBe("malformed");
  });
});

describe("dual class emitters", () => {
  it("builds YDQ, YDS and YDR", () => {
    expect(out.demonis.dualClassQuery()).toBe("YDQ");
    expect(out.demonis.dualClassChoose(22)).toBe("YDS|22");
    expect(out.demonis.dualClassRemove()).toBe("YDR");
    expect(() => out.demonis.dualClassChoose(1.5)).toThrow(RangeError);
  });
});

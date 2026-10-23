import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

describe("dialog packets", () => {
  it("parses DCK", () => {
    expect(parse("DCK-2")).toEqual({ kind: "dialog.create", actorId: -2 });
  });

  it("parses DQ with args and answers", () => {
    expect(parse("DQ3254;Aeren|2945;2946")).toEqual({
      kind: "dialog.question",
      questionId: 3254,
      args: ["Aeren"],
      answers: [2945, 2946],
    });
    expect(parse("DQ3254;Aeren,7|2945")).toEqual({
      kind: "dialog.question",
      questionId: 3254,
      args: ["Aeren", "7"],
      answers: [2945],
    });
  });

  it("parses DQ without answers", () => {
    expect(parse("DQ12")).toEqual({
      kind: "dialog.question",
      questionId: 12,
      args: [],
      answers: [],
    });
    expect(parse("DQ3772|3400")).toEqual({
      kind: "dialog.question",
      questionId: 3772,
      args: [],
      answers: [3400],
    });
  });

  it("parses DV and flags malformed DQ", () => {
    expect(parse("DV")).toEqual({ kind: "dialog.leave" });
    expect(parse("DQx").kind).toBe("malformed");
    expect(parse("DQ12|a").kind).toBe("malformed");
  });

  it("emits the client lines", () => {
    expect(out.dialog.talk(-2)).toBe("DC-2");
    expect(out.dialog.answer(3772, 3400)).toBe("DR3772|3400");
    expect(out.dialog.leave()).toBe("DV");
  });
});

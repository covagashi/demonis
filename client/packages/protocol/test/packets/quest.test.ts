import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

// Líneas reales de `fixtures/golden/quest/*.jsonl` (Dcuno, sprint 29 T1).
describe("QL parser", () => {
  it("parses QL empty list with plus", () => {
    expect(parse("QL+")).toEqual({ kind: "quest.list", quests: [] });
  });

  it("parses QL with finished and pending quests", () => {
    expect(parse("QL+613;1|556;0|181;1|172;0")).toEqual({
      kind: "quest.list",
      quests: [
        { id: 613, done: true },
        { id: 556, done: false },
        { id: 181, done: true },
        { id: 172, done: false },
      ],
    });
    expect(parse("QL+613;0")).toEqual({
      kind: "quest.list",
      quests: [{ id: 613, done: false }],
    });
  });

  it("rejects malformed QL", () => {
    expect(parse("QL").kind).toBe("malformed");
    expect(parse("QL613;0").kind).toBe("malformed");
    expect(parse("QL+613").kind).toBe("malformed");
    expect(parse("QL+613;2").kind).toBe("malformed");
    expect(parse("QL+613;0|").kind).toBe("malformed");
  });
});

describe("QS parser", () => {
  it("parses QS with empty previous and dialog", () => {
    // Nativa en curso: anterior vacía, siguiente 342, diálogo 3646.
    expect(parse("QS181|343|745,0||342|3646;")).toEqual({
      kind: "quest.detail",
      id: 181,
      currentStep: 343,
      objectives: [{ id: 745, done: false }],
      previousStep: null,
      nextStep: 342,
      dialogId: 3646,
      dialogParams: "",
    });
    // Frigost: anterior y siguiente vacías.
    expect(parse("QS613|1201|3994,0|||32014;")).toEqual({
      kind: "quest.detail",
      id: 613,
      currentStep: 1201,
      objectives: [{ id: 3994, done: false }],
      previousStep: null,
      nextStep: null,
      dialogId: 32014,
      dialogParams: "",
    });
    // Sin diálogo: `;` solo.
    expect(parse("QS9|5|1,1;2,0|4|6|;")).toMatchObject({
      kind: "quest.detail",
      currentStep: 5,
      previousStep: 4,
      nextStep: 6,
      dialogId: null,
      dialogParams: "",
      objectives: [
        { id: 1, done: true },
        { id: 2, done: false },
      ],
    });
  });

  it("parses QS with several objectives and without current step", () => {
    expect(parse("QS556|1242|4072,0;4073,0;4074,0|||32041;")).toMatchObject({
      kind: "quest.detail",
      objectives: [
        { id: 4072, done: false },
        { id: 4073, done: false },
        { id: 4074, done: false },
      ],
    });
    expect(parse("QS7|||||;")).toMatchObject({
      kind: "quest.detail",
      id: 7,
      currentStep: null,
      objectives: [],
    });
  });

  it("keeps dialog parameters after the semicolon", () => {
    expect(parse("QS7|1|2,0|||55;a;b")).toMatchObject({
      dialogId: 55,
      dialogParams: "a;b",
    });
  });

  it("rejects malformed QS", () => {
    expect(parse("QS").kind).toBe("malformed");
    expect(parse("QS613|1201|3994,0|||32014").kind).toBe("malformed");
    expect(parse("QS613|1201|3994|||32014;").kind).toBe("malformed");
    expect(parse("QS613|x|3994,0|||32014;").kind).toBe("malformed");
    expect(parse("QS613|1201|3994,0|32014;").kind).toBe("malformed");
  });
});

describe("quest emitters", () => {
  it("builds QL and QS", () => {
    expect(out.quest.list()).toBe("QL");
    expect(out.quest.detail(613)).toBe("QS613");
    expect(() => out.quest.detail(1.5)).toThrow(RangeError);
  });
});

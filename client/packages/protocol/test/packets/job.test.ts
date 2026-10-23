import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

describe("job packets", () => {
  it("parses JS craft and harvest skills", () => {
    // Capturas de fixtures/golden/job/learn-miner.jsonl.
    expect(
      parse("JS|2;6~1~2~0~5950,101~2~0~0~50|26;68~1~2~0~5950,23~2~0~0~50"),
    ).toEqual({
      kind: "job.skills",
      jobs: [
        {
          jobId: 2,
          skills: [
            { skillId: 6, min: 1, max: 2, time: 5950, craft: false },
            { skillId: 101, min: 2, max: 0, chance: 50, craft: true },
          ],
        },
        {
          jobId: 26,
          skills: [
            { skillId: 68, min: 1, max: 2, time: 5950, craft: false },
            { skillId: 23, min: 2, max: 0, chance: 50, craft: true },
          ],
        },
      ],
    });
  });

  it("parses JS with no jobs or no skills", () => {
    expect(parse("JS")).toEqual({ kind: "job.skills", jobs: [] });
    expect(parse("JS|2;")).toEqual({
      kind: "job.skills",
      jobs: [{ jobId: 2, skills: [] }],
    });
    expect(parse("JS|2;6~1~2~0").kind).toBe("malformed");
  });

  it("parses JX levels and experience", () => {
    expect(parse("JX|24;3;140;200;271;|2;1;0;0;50;")).toEqual({
      kind: "job.xp",
      jobs: [
        { jobId: 24, level: 3, xpMin: 140, xp: 200, xpNext: 271 },
        { jobId: 2, level: 1, xpMin: 0, xp: 0, xpNext: 50 },
      ],
    });
    expect(parse("JX|24;3;140;200;271").kind).toBe("malformed");
  });

  it("parses JO option bits", () => {
    expect(parse("JO1|5|3")).toEqual({
      kind: "job.options",
      clientIndex: 1,
      cheap: true,
      freeOnFail: false,
      noResource: true,
      publicSlots: 3,
    });
    expect(parse("JO0|0|0")).toMatchObject({
      cheap: false,
      freeOnFail: false,
      noResource: false,
    });
    expect(parse("JO0|2|0")).toMatchObject({ freeOnFail: true });
    expect(parse("JO0|x|0").kind).toBe("malformed");
  });

  it("parses JN level up", () => {
    expect(parse("JN24|3")).toEqual({
      kind: "job.level",
      jobId: 24,
      level: 3,
    });
    expect(parse("JN24").kind).toBe("malformed");
  });

  it("emits JO", () => {
    expect(out.job.options(1, 5, 3)).toBe("JO1|5|3");
  });
});

describe("craft and harvest packets (sprint 24 T3)", () => {
  it("parses Ec results", () => {
    expect(parse("EcK;468")).toEqual({
      kind: "job.craftResult",
      ok: true,
      templateId: 468,
    });
    expect(parse("EcEI")).toEqual({
      kind: "job.craftResult",
      ok: false,
      reason: "invalid",
    });
    expect(parse("EcEF")).toEqual({
      kind: "job.craftResult",
      ok: false,
      reason: "failed",
    });
    expect(parse("EcX").kind).toBe("malformed");
  });

  it("parses EA and Ea series markers", () => {
    expect(parse("EA0")).toEqual({ kind: "job.craftRepeat", event: "start" });
    expect(parse("Ea1")).toEqual({
      kind: "job.craftRepeat",
      event: "end",
      result: "done",
    });
    expect(parse("Ea2")).toMatchObject({ result: "interrupted" });
    expect(parse("Ea4")).toMatchObject({ result: "broken" });
    expect(parse("Ea9").kind).toBe("malformed");
  });

  it("parses IQ and IO", () => {
    expect(parse("IQ38|2")).toEqual({
      kind: "info.quantity",
      actorId: 38,
      quantity: 2,
    });
    expect(parse("IO38|+468")).toEqual({
      kind: "info.objectSign",
      actorId: 38,
      success: true,
      templateId: 468,
    });
    expect(parse("IO38|-")).toEqual({
      kind: "info.objectSign",
      actorId: 38,
      success: false,
      templateId: null,
    });
  });

  it("tells the harvest YHQ from the hero quest ticket", () => {
    expect(parse("YHQ|10304|336|0")).toEqual({
      kind: "job.harvestEnd",
      mapId: 10304,
      cell: 336,
      actionId: 0,
    });
    expect(parse("YHQ|38|0123abcd-0123-4567-89ab-0123456789ab").kind).toBe(
      "heroes.questTicket",
    );
  });

  it("emits craft repeat, stop and replay", () => {
    expect(out.job.craftRepeat(5)).toBe("EMR5");
    expect(out.job.stopRepeat()).toBe("EMr");
    expect(out.job.replay()).toBe("EL");
  });
});

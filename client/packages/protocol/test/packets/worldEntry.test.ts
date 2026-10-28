import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

// Líneas reales de fixtures/golden (item/quickset-login.jsonl, move/mapchange.jsonl).
describe("world entry packets (sprint 32 T4.1)", () => {
  it("parses eL with a negative int32 mask", () => {
    // 2 << (b - 2) por gesto: la máscara -2145386498 desborda el int de Java (gesto 32).
    const p = parse("eL-2145386498|0");
    expect(p.kind).toBe("char.emotes");
    if (p.kind !== "char.emotes") return;
    expect(p.mask).toBe(-2145386498);
    expect(p.emotes).toContain(32);
    expect(p.emotes).toEqual([...p.emotes].sort((a, b) => a - b));
  });

  it("parses eL with a small mask", () => {
    expect(parse("eL3|0")).toEqual({
      kind: "char.emotes",
      mask: 3,
      emotes: [1, 2],
    });
  });

  it("rejects eL without the trailing field", () => {
    expect(parse("eL3").kind).toBe("malformed");
  });

  it("parses ZS", () => {
    expect(parse("ZS0")).toEqual({ kind: "char.alignment", alignment: 0 });
    expect(parse("ZSx").kind).toBe("malformed");
  });

  it("parses al", () => {
    expect(parse("al|0;0|1;2|1100;1")).toEqual({
      kind: "conquest.subareas",
      subareas: [
        { subareaId: 0, alignment: 0 },
        { subareaId: 1, alignment: 2 },
        { subareaId: 1100, alignment: 1 },
      ],
    });
    expect(parse("al").kind).toBe("malformed");
    expect(parse("al|1").kind).toBe("malformed");
  });

  it("parses YRC", () => {
    expect(parse("YRC1|base|true")).toEqual({
      kind: "demonis.runeShield",
      colorMode: "base",
      enabled: true,
    });
    expect(parse("YRC1|base|false")).toMatchObject({ enabled: false });
    expect(parse("YRC1|base").kind).toBe("malformed");
    expect(parse("YRC1|base|yes").kind).toBe("malformed");
  });

  it("parses GDD capabilities", () => {
    const p = parse("GDD777");
    expect(p).toMatchObject({
      kind: "map.capabilities",
      mask: 777,
      noAggression: true,
      arena: false,
      dungeon: false,
      noChallenge: true,
      noCollector: false,
      noMerchant: false,
      subscribersOnly: false,
      noPrism: false,
      noSaveTeleport: true,
      noTeleport: true,
    });
    expect(parse("GDD0")).toMatchObject({ mask: 0, arena: false });
    expect(parse("GDD-1").kind).toBe("malformed");
    expect(parse("GDD").kind).toBe("malformed");
  });

  it("parses EW", () => {
    expect(parse("EW+38|")).toEqual({
      kind: "job.publicCrafts",
      actorId: 38,
      visible: true,
      skills: [],
    });
    expect(parse("EW+38|11;12")).toMatchObject({ skills: [11, 12] });
    expect(parse("EW-38")).toEqual({
      kind: "job.publicCrafts",
      actorId: 38,
      visible: false,
      skills: [],
    });
    expect(parse("EW38|").kind).toBe("malformed");
  });
});

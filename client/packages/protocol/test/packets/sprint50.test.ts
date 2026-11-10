import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseServer } from "../../src/registry";

describe("sprint 50: combate", () => {
  it("emits the shown cell, the challenge target request and the collector attack", () => {
    // `GameClient.java:6409-6411` (Gf), `:6403-6405` (Gd, `split("i")[1]`) y `:6621-6630` (GA909).
    expect(out.fight.showCell(284)).toBe("Gf284");
    expect(out.fight.showChallengeTarget(3)).toBe("Gdi3");
    expect(out.fight.attackCollector(-10000)).toBe("GA909-10000");
    expect(() => out.fight.showCell(1.5)).toThrow(RangeError);
  });

  it("parses the server answer Gf<id>|<cell> (team mark or challenge target)", () => {
    // `SocketManager.java:1904-1921`.
    expect(parseServer("Gf-1|100", DEFAULT_PARSE_CONTEXT)).toEqual({
      kind: "map.cellMark",
      fighterId: -1,
      cell: 100,
    });
  });
});

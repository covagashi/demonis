import type { FixtureRecord } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import {
  parseTestClock,
  rendererQuery,
  replayInfo,
} from "../../src/main/replayInfo";

const rec = (dir: "in" | "out", line: string, s = "h1"): FixtureRecord => ({
  t: 1,
  dir,
  s,
  ch: "game",
  line,
});

describe("replay info", () => {
  it("replay info reads the session, server and character of the scenario", () => {
    const info = replayInfo([
      rec("in", "HG"),
      rec("out", "AX2"),
      rec("out", "AS38"),
      rec("out", "AS99", "h2"),
    ]);
    expect(info).toEqual({ sessionId: "h1", serverId: 2, characterId: 38 });
  });

  it("replay info tolerates scenarios without choices", () => {
    expect(replayInfo([])).toBeNull();
    expect(replayInfo([rec("in", "HG")])).toEqual({
      sessionId: "h1",
      serverId: null,
      characterId: null,
    });
  });

  it("replay info only opens a session for scenarios that enter the world", () => {
    expect(
      rendererQuery({
        replay: { sessionId: "h1", serverId: 2, characterId: null },
        perf: false,
      }),
    ).toBe("");
  });

  it("replay info builds the renderer query", () => {
    expect(rendererQuery({ replay: null, perf: false })).toBe("");
    expect(rendererQuery({ replay: null, perf: true })).toBe("perf=1");
    expect(
      rendererQuery({
        replay: { sessionId: "h1", serverId: 2, characterId: 38 },
        perf: false,
      }),
    ).toBe("replay=h1&server=2&character=38");
    expect(
      rendererQuery({
        replay: { sessionId: "h1", serverId: null, characterId: null },
        perf: true,
      }),
    ).toBe("perf=1");
    // Sin servidor elegido pero con personaje, sí se abre (el login usa el primer servidor).
    expect(
      rendererQuery({
        replay: { sessionId: "h1", serverId: null, characterId: 38 },
        perf: false,
      }),
    ).toBe("replay=h1&character=38");
  });

  it("DC_TEST_CLOCK freezes the session clock only in replay mode", () => {
    expect(parseTestClock("1000000")).toBe(1_000_000);
    expect(parseTestClock(undefined)).toBeNull();
    expect(parseTestClock("0")).toBeNull();
    expect(parseTestClock("abc")).toBeNull();
    const info = { sessionId: "h1", serverId: null, characterId: 38 };
    expect(rendererQuery({ replay: info, perf: false, clock: 1_000_000 })).toBe(
      "replay=h1&character=38&clock=1000000",
    );
    expect(rendererQuery({ replay: null, perf: false, clock: 1 })).toBe("");
  });
});

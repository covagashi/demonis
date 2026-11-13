import { createFakeClock } from "@dc/game-core";
import { describe, expect, it } from "vitest";

import {
  loadReplay,
  parseScenario,
  replayRendererSearch,
  replayRequest,
} from "../src/replay";

const SCENARIO = [
  '{"t":0,"dir":"in","s":"h1","ch":"login","line":"HCabc"}',
  '{"t":5,"dir":"out","s":"h1","ch":"game","line":"AX601"}',
  "",
  '{"t":9,"dir":"out","s":"h1","ch":"game","line":"AS42"}',
].join("\n");

describe("web replay (sprint 39)", () => {
  it("reads the request from the query, same origin only", () => {
    expect(replayRequest("")).toBeNull();
    expect(replayRequest("?replaySrc=//evil.example/x.jsonl")).toBeNull();
    expect(replayRequest("?replaySrc=https://evil.example/x.jsonl")).toBeNull();
    expect(
      replayRequest(
        "?replaySrc=/__dc/a.jsonl&replaySpeed=0&replayInteractive=1",
      ),
    ).toEqual({
      src: "/__dc/a.jsonl",
      speed: 0,
      interactive: true,
      gateTimeoutMs: null,
    });
    expect(
      replayRequest("?replaySrc=/a.jsonl&replayGateMs=60000")?.gateTimeoutMs,
    ).toBe(60000);
    expect(
      replayRequest("?replaySrc=/a.jsonl&replayGateMs=-5")?.gateTimeoutMs,
    ).toBeNull();
    expect(replayRequest("?replaySrc=/a.jsonl&replaySpeed=-2")?.speed).toBe(1);
  });

  it("rewrites the query", () => {
    const records = parseScenario(SCENARIO);
    expect(records).toHaveLength(3);
    expect(
      replayRendererSearch(
        "?replaySrc=/a.jsonl&clock=1000000&test=1&assetsDemo=ready",
        records,
        false,
      ),
    ).toBe(
      "?assetsDemo=ready&replay=h1&server=601&character=42&clock=1000000&test=1",
    );
    // Interactiva: el renderer arranca en el login y el reloj no se congela.
    expect(
      replayRendererSearch("?replaySrc=/a.jsonl&clock=5&test=1", records, true),
    ).toBe("?test=1");
  });

  it("fails with the line number of a broken record", () => {
    expect(() => parseScenario('{"t":0}\nnope')).toThrow(/línea 1/);
  });

  it("loads the scenario into a replay transport", async () => {
    const asked: string[] = [];
    const setup = await loadReplay(
      "?replaySrc=/s.jsonl&replaySpeed=0",
      async (src) => {
        asked.push(src);
        return SCENARIO;
      },
      createFakeClock(0),
    );
    expect(asked).toEqual(["/s.jsonl"]);
    expect(setup?.search).toBe("?replay=h1&server=601&character=42");
    expect(typeof setup?.transport.open).toBe("function");
    expect(
      await loadReplay("?test=1", async () => "", createFakeClock(0)),
    ).toBeNull();
  });
});

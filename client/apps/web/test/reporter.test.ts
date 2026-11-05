import { createFakeClock } from "@dc/game-core";
import { describe, expect, it } from "vitest";
import { reportEndpoint, telemetryEnabled } from "../src/telemetry/install";
import {
  createReporter,
  describeAgent,
  fingerprint,
} from "../src/telemetry/reporter";

function setup(extra: { maxEvents?: number } = {}) {
  const clock = createFakeClock(Date.UTC(2026, 10, 5, 12));
  const sent: Array<{ sid: string; events: Array<Record<string, unknown>> }> =
    [];
  const r = createReporter({
    sid: "tab-1",
    version: "1.0.0",
    browser: "Firefox 140",
    os: "Linux",
    clock,
    send: (body) => sent.push(JSON.parse(body)),
    ...extra,
  });
  return { clock, sent, r };
}

describe("reporter (sprint 41, T2)", () => {
  it("batches with context and breadcrumbs; errors go out after 1 s", () => {
    const { clock, sent, r } = setup();
    r.setContext({ map: 7411, player: "Dcuno" });
    r.breadcrumb("h1 do craft");
    r.report({ kind: "job.craftNoAnswer", level: "warn", msg: "sin Ec" });
    clock.advance(1000);
    expect(sent).toEqual([]);
    r.report({ kind: "js.error", msg: "boom" });
    clock.advance(1000);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.sid).toBe("tab-1");
    expect(sent[0]?.events.map((e) => e.kind)).toEqual([
      "job.craftNoAnswer",
      "js.error",
    ]);
    expect(sent[0]?.events[1]).toMatchObject({
      level: "error",
      version: "1.0.0",
      browser: "Firefox 140",
      os: "Linux",
      map: 7411,
      player: "Dcuno",
      at: "2026-11-05T12:00:01.000Z",
    });
    expect(sent[0]?.events[1]?.breadcrumbs).toEqual([
      "12:00:00.000 h1 do craft",
    ]);
  });

  it("limits repeats per fingerprint and per tab, and counts the suppressed ones", () => {
    const { clock, sent, r } = setup({ maxEvents: 7 });
    for (let i = 0; i < 9; i++)
      r.report({
        kind: "console.warn",
        level: "warn",
        msg: `tile ${i} missing`,
      });
    r.report({ kind: "js.error", msg: "a" });
    r.report({ kind: "js.error", msg: "b" });
    r.report({ kind: "js.error", msg: "c" });
    clock.advance(5000);
    const events = sent.flatMap((b) => b.events);
    expect(events.filter((e) => e.kind === "console.warn")).toHaveLength(5);
    expect(events).toHaveLength(7);
    expect(r.stats()).toMatchObject({ sent: 7, suppressed: 5 });
    expect(fingerprint({ kind: "x", msg: "map 7411 cell 33" })).toBe(
      "x|map # cell #",
    );
  });

  it("endpoint, switches and user agent", () => {
    expect(reportEndpoint("ws://127.0.0.1:8090")).toBe(
      "http://127.0.0.1:8090/report",
    );
    expect(reportEndpoint("wss://pippop.shop/")).toBe(
      "https://pippop.shop/report",
    );
    expect(telemetryEnabled(true, "")).toBe(true);
    expect(telemetryEnabled(true, "?replaySrc=/x.json")).toBe(false);
    expect(telemetryEnabled(true, "?test=1&telemetry=1")).toBe(true);
    expect(telemetryEnabled(false, "")).toBe(false);
    expect(
      describeAgent(
        "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0",
      ),
    ).toEqual({ browser: "Firefox 140", os: "Linux" });
    expect(
      describeAgent(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0",
      ),
    ).toEqual({ browser: "Edge 141", os: "Windows" });
  });
});

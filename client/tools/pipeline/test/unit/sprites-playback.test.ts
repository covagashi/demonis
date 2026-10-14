import { describe, expect, it } from "vitest";

import {
  condHolds,
  type SimTimeline,
  simulate,
} from "../../src/sprites/playback";
import type { TimelineEvent } from "../../src/sprites/types";

function timeline(
  frames: number,
  events: TimelineEvent[] = [],
  subs: Record<number, { d: string; sub: number; i: number }[]> = {},
  deadFrames = 0,
): SimTimeline {
  const byFrame = new Map<number, TimelineEvent[]>();
  for (const e of events) byFrame.set(e.f, [...(byFrame.get(e.f) ?? []), e]);
  return {
    frames,
    deadFrames,
    events: byFrame,
    subsAt: (f) => subs[f] ?? [],
  };
}

describe("playback simulation", () => {
  it("a looping timeline repeats at its first frame", () => {
    const r = simulate(timeline(5), new Map());
    expect(r.ticks.map((t) => t.f)).toEqual([0, 1, 2, 3, 4]);
    expect(r.loopFrom).toBe(0);
    expect(r.next).toBeNull();
    expect(r.capped).toBe(false);
  });

  it("stop leaves a single fixed tick", () => {
    const r = simulate(
      timeline(
        8,
        [
          { f: 0, type: "goto", frame: 6, play: false },
          { f: 6, type: "stop" },
        ],
        {},
        3,
      ),
      new Map(),
    );
    expect(r.ticks.map((t) => t.f)).toEqual([6]);
    expect(r.loopFrom).toBe(0);
  });

  it("an anim event ends the recording and names the next animation", () => {
    const r = simulate(
      timeline(
        4,
        [
          { f: 1, type: "sound", id: "punch" },
          { f: 1, type: "end" },
          { f: 3, type: "anim", name: "static" },
        ],
        {},
        2,
      ),
      new Map(),
    );
    expect(r.ticks.length).toBe(4);
    expect(r.loopFrom).toBeNull();
    expect(r.next).toBe("static");
    expect(r.ticks[1]?.events).toEqual([
      { f: 1, type: "sound", id: "punch" },
      { f: 1, type: "end" },
    ]);
  });

  it("conditions use the default scenario", () => {
    expect(condHolds(undefined)).toBe(true);
    expect(condHolds([{ k: "lastAnim", eq: "x" }])).toBe(false);
    expect(condHolds([{ k: "lastAnim", eq: "x", not: true }])).toBe(true);
    expect(condHolds([{ k: "random", draw: 0, n: 3, op: "==", v: 0 }])).toBe(
      true,
    );
    expect(condHolds([{ k: "random", draw: 0, n: 3, op: ">", v: 0 }])).toBe(
      false,
    );
    expect(condHolds([{ k: "opaque" }])).toBe(false);
  });

  it("a nested timeline keeps its own playhead and loops independently", () => {
    // raíz de 6 frames con una sub de 2 frames colocada desde el frame 2
    const root = timeline(6, [], {
      2: [{ d: "5", sub: 9, i: 0 }],
      3: [{ d: "5", sub: 9, i: 0 }],
      4: [{ d: "5", sub: 9, i: 0 }],
      5: [{ d: "5", sub: 9, i: 0 }],
    });
    const subs = new Map([[9, timeline(2)]]);
    const r = simulate(root, subs);
    expect(r.ticks.length).toBe(6);
    const frames = r.ticks.map((t) => t.subs.get("5|9|0"));
    // la sub nace en 0 al aparecer y recorre sus frames sin depender de la raíz
    expect(frames).toEqual([undefined, undefined, 0, 1, 0, 1]);
    expect(r.loopFrom).toBe(0);
  });

  it("coprime loops are cut at the tick cap and loop from 0", () => {
    const root = timeline(7, [], {
      0: [{ d: "1", sub: 3, i: 0 }],
      1: [{ d: "1", sub: 3, i: 0 }],
      2: [{ d: "1", sub: 3, i: 0 }],
      3: [{ d: "1", sub: 3, i: 0 }],
      4: [{ d: "1", sub: 3, i: 0 }],
      5: [{ d: "1", sub: 3, i: 0 }],
      6: [{ d: "1", sub: 3, i: 0 }],
    });
    const r = simulate(root, new Map([[3, timeline(5)]]));
    // mcm(7, 5) = 35 ticks hasta repetir el estado completo
    expect(r.ticks.length).toBe(35);
    expect(r.loopFrom).toBe(0);
    expect(r.capped).toBe(false);
    const capped = simulate(root, new Map([[3, timeline(5)]]), 10);
    expect(capped.capped).toBe(true);
    expect(capped.ticks.length).toBe(10);
    expect(capped.loopFrom).toBe(0);
  });
});

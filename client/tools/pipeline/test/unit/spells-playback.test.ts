import { describe, expect, it } from "vitest";

import { type SimTimeline, simulate } from "../../src/sprites/playback";
import type { TimelineEvent } from "../../src/sprites/types";

function timeline(
  frames: number,
  events: TimelineEvent[] = [],
  subs: Record<number, { d: string; sub: number; i: number }[]> = {},
): SimTimeline {
  const byFrame = new Map<number, TimelineEvent[]>();
  for (const e of events) byFrame.set(e.f, [...(byFrame.get(e.f) ?? []), e]);
  return {
    frames,
    deadFrames: 0,
    events: byFrame,
    subsAt: (f) => subs[f] ?? [],
  };
}

const spell = { spell: true };

describe("spell playback", () => {
  it("stops recording when the effect removes itself from a nested clip", () => {
    // raíz de 1 frame con una sub de 5 frames; la sub borra al contenedor (`_parent`) en el frame 3
    const root = timeline(1, [], { 0: [{ d: "1", sub: 7, i: 0 }] });
    const sub = timeline(5, [{ f: 3, type: "remove", up: 1 }]);
    const r = simulate(root, new Map([[7, sub]]), 100, spell);
    expect(r.ticks.length).toBe(4);
    expect(r.removed).toBe(true);
    expect(r.loopFrom).toBeNull();
    expect(r.ticks[3]?.events).toEqual([
      { f: 3, type: "remove", scope: "effect" },
    ]);
  });

  it("treats this.removeMovieClip() on the root as removing the effect", () => {
    const root = timeline(3, [{ f: 1, type: "remove", up: 0 }]);
    const r = simulate(root, new Map(), 100, spell);
    expect(r.ticks.length).toBe(2);
    expect(r.removed).toBe(true);
  });

  it("hides a nested clip that removes itself and keeps the effect running", () => {
    // la sub se borra a sí misma en su frame 1 (`this`); la raíz sigue 4 frames y se repite
    const root = timeline(4, [], {
      0: [{ d: "2", sub: 9, i: 0 }],
      1: [{ d: "2", sub: 9, i: 0 }],
      2: [{ d: "2", sub: 9, i: 0 }],
      3: [{ d: "2", sub: 9, i: 0 }],
    });
    const sub = timeline(3, [{ f: 1, type: "remove", up: 0 }]);
    const r = simulate(root, new Map([[9, sub]]), 100, spell);
    expect(r.removed).toBeUndefined();
    // tick 1: se ejecuta el borrado, la sub ya no se dibuja; los siguientes la ocultan
    expect(r.ticks[1]?.events).toEqual([
      { f: 1, type: "remove", scope: "clip" },
    ]);
    expect([...(r.ticks[1]?.subs.keys() ?? [])]).toEqual([]);
    expect(r.ticks[1]?.hidden).toEqual(["2|9|0"]);
    expect(r.ticks[2]?.hidden).toEqual(["2|9|0"]);
    // el primer ciclo lleva la sub (tick 0); el segundo, ya borrada, repite desde el tick 1
    expect(r.ticks.length).toBe(5);
    expect(r.ticks[4]?.hidden).toEqual(["2|9|0"]);
    expect(r.loopFrom).toBe(1);
  });

  it("runs the code of a one-frame clip only once (T5)", () => {
    // raíz de 1 frame con un sonido y una sub de 4 frames: el sonido suena en el tick 0 y no más
    const root = timeline(1, [{ f: 0, type: "sound", id: "a" }], {
      0: [{ d: "1", sub: 7, i: 0 }],
    });
    const sub = timeline(4, [{ f: 2, type: "sound", id: "b" }]);
    const r = simulate(root, new Map([[7, sub]]), 100, spell);
    const sounds = r.ticks.flatMap((t) =>
      t.events.filter((e) => e.type === "sound"),
    );
    expect(sounds).toEqual([
      { f: 0, type: "sound", id: "a" },
      { f: 2, type: "sound", id: "b" },
    ]);
  });

  it("does not end a spell recording on an anim event", () => {
    const root = timeline(3, [{ f: 1, type: "anim", name: "static" }]);
    const r = simulate(root, new Map(), 100, spell);
    expect(r.next).toBeNull();
    expect(r.ticks.length).toBe(3);
  });

  it("is unchanged for sprites: no hidden clips and no removal", () => {
    const root = timeline(2, [{ f: 1, type: "remove", up: 0 }]);
    const r = simulate(root, new Map());
    expect(r.removed).toBeUndefined();
    expect(r.ticks.every((t) => t.hidden.length === 0)).toBe(true);
  });
});

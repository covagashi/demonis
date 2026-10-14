import { describe, expect, it } from "vitest";

import { createEffect, type Instr, MAX_STEPS } from "../src/index";
import { framesRoot, leavesFor, program } from "./support/programs";

const inputs = { level: 1, angle: 0, displayType: 11, seed: 1 };

/** `this.<method>()` */
const callOnThis = (method: string): Instr[] => [
  { op: "Push", a: [0, "this"] },
  { op: "GetVariable" },
  { op: "Push", a: [method] },
  { op: "CallMethod" },
  { op: "Pop" },
];

describe("effect events and output", () => {
  it("emits sound, end and remove in order and finishes", () => {
    const p = program([
      [
        { op: "Push", a: ["snd", 1, "SOMA"] },
        { op: "GetVariable" },
        { op: "Push", a: ["playSound"] },
        { op: "CallMethod" },
        { op: "Pop" },
        ...callOnThis("end"),
        ...callOnThis("removeMovieClip"),
      ],
    ]);
    const e = createEffect(p, inputs);
    const r = e.step();
    expect(r.events).toEqual([
      { type: "sound", id: "snd" },
      { type: "end" },
      { type: "remove" },
    ]);
    expect(r.done).toBe(true);
    expect(r.clips).toEqual([]);
    expect(e.step()).toEqual({ clips: [], events: [], done: true });
  });

  it("times out after 1200 steps when the effect never removes itself", () => {
    const p = program([[]], {
      root: framesRoot(1),
      leaves: leavesFor(1),
    });
    const e = createEffect(p, { ...inputs, x: 5, y: 7 });
    let last = e.step();
    expect(last.clips).toEqual([{ piece: "10", m: [1, 0, 0, 1, 5, 7] }]);
    for (let s = 1; s < MAX_STEPS - 1; s++) {
      last = e.step();
      expect(last.done).toBe(false);
    }
    last = e.step();
    expect(last).toEqual({
      clips: [],
      events: [{ type: "timeout" }],
      done: true,
    });
  });

  it("runs the host hooks with setProp, getProp and call", () => {
    const p = program([[]], {
      root: framesRoot(1),
      leaves: leavesFor(1),
    });
    const e = createEffect(p, inputs);
    const seen: unknown[] = [];
    e.setOnInit((api) => {
      api.setProp("", "_x", 10);
      api.setProp("", "_rotation", 90);
      seen.push(api.getProp("", "_x"), api.getProp("", "level"));
    });
    let frames = 0;
    e.setOnEnterFrame((api) => {
      frames += 1;
      api.setProp("", "_y", frames);
    });
    const first = e.step();
    expect(seen).toEqual([10, 1]);
    const m = first.clips[0]?.m ?? [];
    expect(m[4]).toBe(10);
    expect(m[0]).toBeCloseTo(0, 9);
    expect(m[1]).toBeCloseTo(1, 9);
    const second = e.step();
    expect(frames).toBe(1);
    expect(second.clips[0]?.m[5]).toBe(1);
  });
});

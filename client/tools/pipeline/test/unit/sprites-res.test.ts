import { describe, expect, it } from "vitest";

import {
  MAX_RES,
  pieceMaxScales,
  resForScale,
} from "../../src/sprites/pieces-res";
import type { PartDef, TrackPlacement } from "../../src/sprites/types";

const scale = (
  s: number,
  tx = 0,
): [number, number, number, number, number, number] => [s, 0, 0, s, tx, 0];

describe("sprites piece resolution", () => {
  it("res rounds the effective scale up in steps of 0.5 above 1.25", () => {
    expect(resForScale(0.7)).toBe(1);
    expect(resForScale(1.25)).toBe(1);
    expect(resForScale(1.26)).toBe(1.5);
    expect(resForScale(2)).toBe(2);
    expect(resForScale(2.01)).toBe(2.5);
    expect(resForScale(9)).toBe(MAX_RES);
    expect(resForScale(Number.NaN)).toBe(1);
  });

  it("effective scale multiplies the matrices of the subs that contain the piece", () => {
    const parts = new Map<string, PartDef>([
      ["1", { tex: "p1" }],
      ["2", { tex: "p2" }],
      ["h3", { accessorySlot: 1, side: "R" }],
    ]);
    const sub: TrackPlacement[][] = [
      [{ d: "1", part: "2", m: scale(1.5) }],
      [{ d: "1", part: "2", m: scale(0.5) }],
    ];
    const anim: TrackPlacement[][] = [
      [
        { d: "1", part: "1", m: scale(0.8) },
        { d: "2", sub: "9", i: 0, m: scale(2) },
        { d: "3", part: "h3", m: scale(5) },
      ],
      [{ d: "1", part: "1", m: scale(1.1) }],
      // las máscaras no pintan: no cuentan
      [{ d: "1", part: "1", m: scale(7), clip: 2 }],
    ];
    const s = pieceMaxScales([anim], new Map([["9", sub]]), parts);
    expect(s.get("p1")).toBeCloseTo(1.1);
    expect(s.get("p2")).toBeCloseTo(3);
    expect(s.has("h3")).toBe(false);
    expect(resForScale(s.get("p2") ?? 0)).toBe(3);
  });
});

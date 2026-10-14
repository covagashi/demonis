import { describe, expect, it } from "vitest";

import { pushVals } from "../../src/avm1/iter";

function pushBody(values: number[][]): Uint8Array {
  return Uint8Array.from(values.flat());
}

function doubleSwapped(v: number): number[] {
  const b = Buffer.alloc(8);
  b.writeDoubleLE(v);
  return [...b.subarray(4, 8), ...b.subarray(0, 4)];
}

describe("avm1 push", () => {
  it("decodes push double with swapped halves", () => {
    const body = pushBody([
      [6, ...doubleSwapped(3.5)],
      [6, ...doubleSwapped(-0.1)],
    ]);
    const vals = pushVals(body, []);
    expect(vals.map((v) => (v.t === "num" ? v.v : v))).toEqual([3.5, -0.1]);
    expect(vals.every((v) => v.t === "num" && !v.int)).toBe(true);
  });
});

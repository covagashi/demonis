import { describe, expect, it } from "vitest";

import { computeUiScale } from "../src/scale";

describe("scale", () => {
  it("scale: computes 1 at 1280x800", () => {
    expect(computeUiScale(1280, 800)).toBe(1);
    expect(computeUiScale(1920, 1200)).toBe(1.5);
    // Manda la dimensión más ajustada.
    expect(computeUiScale(1920, 800)).toBe(1);
  });

  it("scale: clamps to 0.75 and 2", () => {
    expect(computeUiScale(640, 400)).toBe(0.75);
    expect(computeUiScale(3840, 2400)).toBe(2);
    expect(computeUiScale(0, 0)).toBe(0.75);
  });
});

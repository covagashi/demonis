import { describe, expect, it } from "vitest";

import {
  externalZIndex,
  HOVER_COLOR_MATRIX,
  LAYER_ORDER,
  MASKED_LAYERS,
  object2ZIndex,
  spriteZIndex,
} from "../src/index";

describe("layers (sprint 12, T1)", () => {
  it("layers: order matches the Flash depths 200..900", () => {
    expect(LAYER_ORDER).toEqual([
      "ground",
      "object1",
      "grid",
      "zone",
      "select",
      "pointer",
      "object2",
      "overlay",
    ]);
    expect(MASKED_LAYERS).not.toContain("overlay");
    expect(MASKED_LAYERS).toHaveLength(7);
  });

  it("layers: object2 zIndex puts an object behind actors of its cell and in front of lower cells", () => {
    expect(object2ZIndex(250)).toBe(25_000);
    expect(externalZIndex(250)).toBe(25_001);
    expect(spriteZIndex(250, 0)).toBe(25_030);
    // Objeto en M tapa a actor en N si y solo si M > N.
    expect(object2ZIndex(251)).toBeGreaterThan(spriteZIndex(250, 69));
    expect(object2ZIndex(250)).toBeLessThan(spriteZIndex(250, 0));
    expect(object2ZIndex(249)).toBeLessThan(spriteZIndex(250, 0));
  });

  it("layers: hover matrix is 0.6 and +80/255 on RGB", () => {
    expect(HOVER_COLOR_MATRIX).toHaveLength(20);
    expect(HOVER_COLOR_MATRIX[0]).toBe(0.6);
    expect(HOVER_COLOR_MATRIX[4]).toBeCloseTo(0.3137, 4);
    expect(HOVER_COLOR_MATRIX[18]).toBe(1);
  });
});

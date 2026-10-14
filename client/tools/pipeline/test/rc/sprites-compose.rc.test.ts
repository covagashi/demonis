import { describe, expect, it } from "vitest";

import { loadCensus } from "../../src/shapes/icon-common";
import {
  bakedFallbackFiles,
  compareSample,
  MISMATCH_THRESHOLD,
  reviewSample,
} from "../../src/sprites/review";
import { base } from "./helpers";

describe("sprites compose", () => {
  it("recomposed frames match arakne full frames on the fixed sample", async () => {
    // la muestra fija: 7 clases, 20 monstruos en modo piezas, 5 monturas y 10 monstruos que el
    // censo hornea y salen en piezas (revisión T8)
    const sample = reviewSample(loadCensus(base), bakedFallbackFiles(base));
    expect(sample.filter((s) => s.group === "class").length).toBe(7);
    expect(sample.filter((s) => s.group === "monster").length).toBe(20);
    expect(sample.filter((s) => s.group === "mount").length).toBe(5);
    expect(sample.filter((s) => s.group === "converted").length).toBe(10);
    const r = await compareSample(base);
    expect(r.comparisons.length).toBeGreaterThan(60);
    // por debajo del 1 % de píxeles distintos o anotado con motivo en sprites/known-issues.json
    expect(r.over).toEqual([]);
    expect(MISMATCH_THRESHOLD).toBe(0.01);
  }, 1800000);
});

/**
 * Lógica pura del banco de rendimiento (sprint 32, T6): percentiles y el veredicto de
 * `pnpm perf -- --compare` (`scripts/perf.ts`) frente a presupuestos y línea base.
 */

import { describe, expect, it } from "vitest";

import { METRICS, percentile } from "../../e2e/perf/budgets";
import { type Baseline, judge } from "../../scripts/perf";

const baseline = (
  metrics: Record<string, number>,
  waivers: Record<string, string> = {},
): Baseline => ({
  schema: 1,
  measuredAt: "2026-10-28T00:00:00.000Z",
  machine: null,
  metrics,
  waivers,
});

const def = (key: string) => {
  const d = METRICS[key];
  if (d === undefined) throw new Error(`sin medida ${key}`);
  return d;
};

describe("perf percentile", () => {
  it("takes the nearest-rank percentile of a sorted list", () => {
    const xs = Array.from({ length: 20 }, (_, i) => i + 1);
    expect(percentile(xs, 50)).toBe(10);
    expect(percentile(xs, 95)).toBe(19);
    expect(percentile(xs, 99)).toBe(20);
    expect(percentile([], 95)).toBeNaN();
  });
});

describe("perf judge", () => {
  const key = "perf-map-busy.frameP95Ms";

  it("passes a measure under budget and near its baseline", () => {
    const v = judge(key, 9, def(key), baseline({ [key]: 8.4 }));
    expect(v.status).toBe("ok");
  });

  it("fails a measure over its budget", () => {
    const v = judge(key, 17, def(key), baseline({ [key]: 8.4 }));
    expect(v.status).toBe("over-budget");
    expect(v.budget).toBe(16.7);
  });

  it("accepts a signed waiver for a budget the machine cannot meet", () => {
    const v = judge(
      key,
      30,
      def(key),
      baseline({ [key]: 30 }, { [key]: "xvfb sin GPU" }),
    );
    expect(v.status).toBe("waived");
    expect(v.note).toContain("xvfb sin GPU");
  });

  it("fails a measure that is more than 10 percent and the floor worse than the baseline", () => {
    const k = "perf-map-busy.frameP50Ms";
    expect(judge(k, 13, def(k), baseline({ [k]: 10 })).status).toBe(
      "regressed",
    );
    // Más del 10 % pero por debajo del suelo de 1 ms: ruido.
    expect(judge(k, 8.9, def(k), baseline({ [k]: 8 })).status).toBe("ok");
  });

  it("treats higher fps as better and never compares informative measures", () => {
    const fps = "perf-map-busy.fps";
    expect(judge(fps, 50, def(fps), baseline({ [fps]: 120 })).status).toBe(
      "info",
    );
    const max = "perf-map-busy.frameMaxMs";
    expect(judge(max, 500, def(max), baseline({ [max]: 10 })).status).toBe(
      "info",
    );
  });

  it("flags a measure without baseline but does not fail it", () => {
    const k = "startup.coldStartMs";
    const v = judge(k, 900, def(k), null);
    expect(v.status).toBe("ok");
    expect(v.note).toBe("sin línea base");
  });
});

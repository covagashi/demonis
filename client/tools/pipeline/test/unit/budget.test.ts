import { describe, expect, it } from "vitest";

import {
  type BudgetCategory,
  type BudgetFile,
  evaluateBudget,
  evaluateCategory,
} from "../../src/verify/budget";

const MIB = 1024 * 1024;

const cat: BudgetCategory = {
  id: "tiles",
  name: "Suelos y objetos",
  paths: ["tiles"],
  target: 100,
};

describe("budget", () => {
  it("budget fails above 10 percent over target", () => {
    // justo en el +10 % no falla; un poco por encima, sí
    expect(evaluateCategory(cat, 110 * MIB, 0.1).fails).toBe(false);
    expect(evaluateCategory(cat, 110.01 * MIB, 0.1).fails).toBe(true);
    expect(evaluateCategory(cat, 80 * MIB, 0.1).fails).toBe(false);
    const r = evaluateCategory(cat, 125 * MIB, 0.1);
    expect(r.fails).toBe(true);
    expect(r.over).toBeCloseTo(0.25, 10);
    expect(r.overTarget).toBeCloseTo(0.25, 10);
  });

  it("an adjusted objective replaces the target", () => {
    const adjusted: BudgetCategory = {
      ...cat,
      adjusted: { value: 200, reason: "medido en T5" },
    };
    const r = evaluateCategory(adjusted, 190 * MIB, 0.1);
    expect(r.objective).toBe(200);
    expect(r.fails).toBe(false);
    // frente a A §9.9 sigue contando como un 90 % por encima
    expect(r.overTarget).toBeCloseTo(0.9, 10);
  });

  it("evaluates every category and reads missing sizes as zero", () => {
    const budget: BudgetFile = {
      schema: 1,
      unit: "MiB",
      tolerance: 0.1,
      categories: [cat, { ...cat, id: "maps", target: 60, paths: ["maps"] }],
    };
    const rows = evaluateBudget(budget, { tiles: 300 * MIB });
    expect(rows.map((r) => [r.id, r.fails])).toEqual([
      ["tiles", true],
      ["maps", false],
    ]);
  });
});

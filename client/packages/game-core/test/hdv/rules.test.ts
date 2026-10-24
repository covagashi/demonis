import { describe, expect, it } from "vitest";

import { hdvLotIndex, hdvTax, isHdvLot } from "../../src/hdv/rules";

describe("hdvTax", () => {
  it("hdvTax truncates like Java (int)(price * (tax / 100))", () => {
    // Capturas de T1: tasa 1,0 % y precio 1000 descuentan 10; con precio 5 la tasa es 0.
    expect(hdvTax(1000, 1)).toBe(10);
    expect(hdvTax(5, 1)).toBe(0);
    expect(hdvTax(99, 1)).toBe(0);
    expect(hdvTax(100, 1)).toBe(1);
    expect(hdvTax(1000, 5)).toBe(50);
    expect(hdvTax(2_000_000_000, 5)).toBe(100_000_000);
    expect(hdvTax(0, 5)).toBe(0);
    expect(hdvTax(-10, 5)).toBe(0);
  });

  it("hdvTax uses float arithmetic: above 16 million it can exceed the exact division", () => {
    // 0.01f es algo mayor que 0.01: estos precios dan 1 más que `floor(precio / 100)`.
    expect(hdvTax(17_585_099, 1)).toBe(175_851);
    expect(Math.floor(17_585_099 / 100)).toBe(175_850);
    expect(hdvTax(1_999_999_999, 1)).toBe(20_000_000);
  });
});

describe("hdv lot helpers", () => {
  it("maps lots to price positions", () => {
    expect([1, 10, 100].map((l) => hdvLotIndex(l as 1 | 10 | 100))).toEqual([
      0, 1, 2,
    ]);
    expect([1, 10, 100, 2, "1"].map(isHdvLot)).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
  });
});

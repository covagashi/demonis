import { describe, expect, it } from "vitest";

import {
  enemiesAround,
  tackleEscapeChance,
  truncateAtTackle,
} from "../../src/rules";

const MAP = { width: 15, cellCount: 15 * 17 + 14 * 16 };

describe("tackleEscapeChance", () => {
  it("tackleEscapeChance: table", () => {
    expect(tackleEscapeChance(0, 0, 0, 0)).toBe(50);
    expect(tackleEscapeChance(100, 0, 0, 0)).toBe(150);
    expect(tackleEscapeChance(0, 0, 100, 0)).toBe(-50);
    expect(tackleEscapeChance(100, 0, 100, 0)).toBe(50);
    expect(tackleEscapeChance(300, 0, 50, 0)).toBe(143);
    // El sprint daba 35, pero aM = 15 y aP = 30 dan trunc(300 * 40 / 95) - 100 = 26.
    expect(tackleEscapeChance(10, 5, 20, 10)).toBe(26);
  });

  it("tackleEscapeChance: state 95 and negative totals", () => {
    expect(tackleEscapeChance(300, 0, 0, 0, true)).toBe(100);
    // aM = max(0, 0 - 50) = 0; aP = max(0, 0 - 50) = 0
    expect(tackleEscapeChance(0, -50, 0, -50)).toBe(50);
    // trunc: 300 * 26 / 51 = 152,94 -> 152 - 100
    expect(tackleEscapeChance(1, 0, 0, 0)).toBe(52);
  });
});

describe("truncateAtTackle", () => {
  it("truncateAtTackle: stops at first cell with 1 to 3 enemies", () => {
    expect(
      truncateAtTackle([270, 285, 300, 315, 330], MAP, new Set([314])),
    ).toEqual([270, 285, 300]);
    const four = new Set([265, 264, 235, 236]);
    expect(enemiesAround(250, 15, MAP.cellCount, four)).toBe(4);
    expect(truncateAtTackle([221, 236, 250, 264], MAP, four)).toEqual([
      221, 236, 250, 264,
    ]);
  });

  it("truncateAtTackle: origin never cuts and no enemies keeps the path", () => {
    expect(truncateAtTackle([300, 330], MAP, new Set([314]))).toEqual([
      300, 330,
    ]);
    expect(truncateAtTackle([270, 285], MAP, new Set())).toEqual([270, 285]);
    expect(truncateAtTackle([], MAP, new Set([1]))).toEqual([]);
  });

  it("enemiesAround: no border filter, ids out of range ignored", () => {
    // celda 0: vecinas 15, 14, -15, -14; la 14 existe (salto de borde)
    expect(enemiesAround(0, 15, MAP.cellCount, new Set([14, 15]))).toBe(2);
    expect(enemiesAround(0, 15, MAP.cellCount, new Set([-15, -14]))).toBe(0);
  });
});

import { describe, expect, it } from "vitest";

import {
  admitModernDecor,
  decodeMapData,
  modernDecorGroundLevel,
} from "../../src/rules";
import { loadMapFixture, plainOf } from "./mapFixtures";

const decorRaw = import.meta.glob(
  "../../../../fixtures/modern-terrain/20605.json",
  { query: "?raw", import: "default", eager: true },
);

/** `graphics` del loader para 20605 (copia de la salida de `demonis-modern-terrain`). */
function graphics20605(): [number, number][] {
  const text = Object.values(decorRaw)[0];
  if (text === undefined)
    throw new Error("falta fixtures/modern-terrain/20605.json");
  return (JSON.parse(String(text)) as { graphics: [number, number][] })
    .graphics;
}

function mapOf(id: number) {
  const fx = loadMapFixture(id);
  return {
    width: fx.width,
    height: fx.height,
    cells: decodeMapData(plainOf(id)),
  };
}

describe("modern decor admit (sprint 29, T13; loader 0x31a8ff)", () => {
  it("admits 20605 with its loader graphics", () => {
    expect(admitModernDecor(mapOf(20605), graphics20605())).toBe(true);
  });

  it("refuses a cell that differs, a layer-1 object or another size", () => {
    const map = mapOf(20605);
    const g = graphics20605();
    const other = g.map((c, i): [number, number] =>
      i === 239 ? [c[0] + 1, c[1]] : c,
    );
    expect(admitModernDecor(map, other)).toBe(false);
    const cells = map.cells.map((c, i) =>
      i === 0 ? { ...c, layerObject1Num: 5 } : c,
    );
    expect(admitModernDecor({ ...map, cells }, g)).toBe(false);
    expect(admitModernDecor({ ...map, height: 17 }, g)).toBe(false);
    expect(admitModernDecor(map, g.slice(0, 594))).toBe(false);
  });

  it("refuses 21605 (not in the loader catalog shape)", () => {
    expect(admitModernDecor(mapOf(21605), graphics20605())).toBe(false);
  });

  it("groundLevel = 7 + floor * 27 / 860", () => {
    expect(modernDecorGroundLevel(0)).toBe(7);
    expect(modernDecorGroundLevel(330)).toBeCloseTo(7 + 8910 / 860, 12);
    expect(modernDecorGroundLevel(-860)).toBe(-20);
  });
});

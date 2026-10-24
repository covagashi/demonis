import type { ItemEffect } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { buildFmRows, type FmStockLike } from "../../src/fm/rows";

const e = (id: number, p1?: number, p2?: number): ItemEffect => {
  const x: ItemEffect = { id };
  if (p1 !== undefined) x.p1 = p1;
  if (p2 !== undefined) x.p2 = p2;
  return x;
};
const hx = (n: number) => n.toString(16);
/** Referencia `<id>#<min>#<max>#0#0d0+0` en hexadecimal. */
const ref = (...rows: [number, number, number][]) =>
  rows.map(([id, mn, mx]) => `${hx(id)}#${hx(mn)}#${hx(mx)}#0#0d0+0`).join(",");
const stock = (template: number, inventory: number, bank = 0): FmStockLike => ({
  template,
  inventory,
  bank,
});

describe("buildFmRows", () => {
  it("buildFmRows: max zero means fixed value", () => {
    const [row] = buildFmRows({
      reference: ref([118, 7, 0]),
      effects: [e(118, 7)],
      stocks: [],
    });
    expect(row).toMatchObject({ min: 7, max: 7, value: 7, modif: null });
    const [over] = buildFmRows({
      reference: ref([118, 7, 0]),
      effects: [e(118, 9)],
      stocks: [],
    });
    expect(over?.modif).toBe(2);
  });

  it("buildFmRows: modif plus over max", () => {
    const [row] = buildFmRows({
      reference: ref([118, 1, 10]),
      effects: [e(118, 14)],
      stocks: [],
    });
    expect(row).toMatchObject({
      kind: "ref",
      min: 1,
      max: 10,
      value: 14,
      modif: 4,
    });
  });

  it("buildFmRows: modif minus under min", () => {
    const [row] = buildFmRows({
      reference: ref([118, 5, 10]),
      effects: [e(118, 2)],
      stocks: [],
    });
    expect(row?.modif).toBe(-3);
  });

  it("buildFmRows: modif dash inside range", () => {
    const [row] = buildFmRows({
      reference: ref([118, 1, 10]),
      effects: [e(118, 6)],
      stocks: [],
    });
    expect(row?.modif).toBeNull();
  });

  it("buildFmRows: exotic row after reference", () => {
    const rows = buildFmRows({
      reference: ref([118, 1, 10], [125, 1, 10]),
      effects: [e(119, 3), e(118, 5), e(125, 5)],
      stocks: [],
    });
    expect(rows.map((r) => [r.effectId, r.kind])).toEqual([
      [118, "ref"],
      [125, "ref"],
      [119, "exo"],
    ]);
    expect(rows[2]).toMatchObject({ min: null, max: null, value: 3, modif: 3 });
  });

  it("buildFmRows: missing reference effect has value 0", () => {
    const [row] = buildFmRows({
      reference: ref([118, 1, 10]),
      effects: [],
      stocks: [],
    });
    expect(row).toMatchObject({ kind: "ref", value: 0, modif: -1 });
  });

  it("buildFmRows: missing reference effect with min 0 has dash", () => {
    const [row] = buildFmRows({
      reference: ref([118, 0, 10]),
      effects: [],
      stocks: [],
    });
    expect(row).toMatchObject({ value: 0, modif: null });
  });

  it("buildFmRows: weapon effect has no runes", () => {
    const [row] = buildFmRows({
      reference: ref([100, 5, 9]),
      effects: [e(100, 7, 9)],
      stocks: [stock(1519, 3)],
    });
    expect(row).toMatchObject({
      kind: "weapon",
      min: null,
      max: null,
      modif: null,
      runes: [null, null, null],
    });
  });

  it("buildFmRows: weapon ids 91 to 100 are weapons, 101 is not", () => {
    for (const id of [91, 95, 100]) {
      expect(
        buildFmRows({
          reference: ref([id, 1, 5]),
          effects: [e(id, 2)],
          stocks: [],
        })[0]?.kind,
      ).toBe("weapon");
    }
    expect(
      buildFmRows({
        reference: ref([101, 1, 5]),
        effects: [e(101, 2)],
        stocks: [],
      })[0]?.kind,
    ).toBe("ref");
  });

  it("buildFmRows: exotic weapon effect stays weapon", () => {
    const rows = buildFmRows({
      reference: ref([118, 1, 5]),
      effects: [e(118, 3), e(97, 4)],
      stocks: [],
    });
    expect(rows[0]?.effectId).toBe(118);
    expect(rows[1]).toMatchObject({
      effectId: 97,
      kind: "weapon",
      modif: null,
      runes: [null, null, null],
    });
  });

  it("buildFmRows: cell disabled without stock", () => {
    const [row] = buildFmRows({
      reference: ref([118, 1, 10]),
      effects: [e(118, 6)],
      stocks: [stock(1519, 0, 0), stock(1545, 2, 1)],
    });
    expect(row?.runes[0]).toEqual({
      template: 1519,
      inventory: 0,
      bank: 0,
      available: false,
    });
    expect(row?.runes[1]).toEqual({
      template: 1545,
      inventory: 2,
      bank: 1,
      available: true,
    });
  });

  it("buildFmRows: cell without any stock entry is disabled with zeros", () => {
    const [row] = buildFmRows({
      reference: ref([118, 1, 10]),
      effects: [e(118, 6)],
      stocks: [],
    });
    expect(row?.runes[2]).toEqual({
      template: 1551,
      inventory: 0,
      bank: 0,
      available: false,
    });
  });

  it("buildFmRows: bank-only stock enables the cell", () => {
    const [row] = buildFmRows({
      reference: ref([118, 1, 10]),
      effects: [e(118, 6)],
      stocks: [stock(1519, 0, 4)],
    });
    expect(row?.runes[0]).toMatchObject({
      inventory: 0,
      bank: 4,
      available: true,
    });
  });

  it("buildFmRows: single rune effect leaves tiers 1 and 2 empty", () => {
    const [row] = buildFmRows({
      reference: ref([111, 1, 1]),
      effects: [e(111, 1)],
      stocks: [stock(1557, 1)],
    });
    expect(row?.runes[0]).toMatchObject({ template: 1557, available: true });
    expect(row?.runes[1]).toBeNull();
    expect(row?.runes[2]).toBeNull();
  });

  it("buildFmRows: effect without runes has three null cells", () => {
    const [row] = buildFmRows({
      reference: ref([9999, 1, 5]),
      effects: [e(9999, 2)],
      stocks: [],
    });
    expect(row?.runes).toEqual([null, null, null]);
  });

  it("buildFmRows: repeated effect values are summed", () => {
    const [row] = buildFmRows({
      reference: ref([118, 1, 10]),
      effects: [e(118, 8), e(118, 5)],
      stocks: [],
    });
    expect(row).toMatchObject({ value: 13, modif: 3 });
  });

  it("buildFmRows: exotic repeated effect makes one row", () => {
    const rows = buildFmRows({
      reference: ref([118, 1, 10]),
      effects: [e(119, 2), e(118, 3), e(119, 4)],
      stocks: [],
    });
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({ effectId: 119, value: 6, modif: 6 });
  });

  it("buildFmRows: rows follow reference order not object order", () => {
    const rows = buildFmRows({
      reference: ref([125, 1, 5], [118, 1, 5], [123, 1, 5]),
      effects: [e(123, 2), e(118, 2), e(125, 2)],
      stocks: [],
    });
    expect(rows.map((r) => r.effectId)).toEqual([125, 118, 123]);
  });

  it("buildFmRows: reference given as parsed effects", () => {
    const [row] = buildFmRows({
      reference: [e(118, 1, 10)],
      effects: [e(118, 12)],
      stocks: [],
    });
    expect(row).toMatchObject({ min: 1, max: 10, modif: 2 });
  });

  it("buildFmRows: rarity pseudo effect f186 is ignored", () => {
    const rows = buildFmRows({
      reference: `${ref([118, 1, 10])},f186#65#0#0#0d0+0`,
      effects: [e(118, 3), e(0xf186, 101)],
      stocks: [],
    });
    expect(rows.map((r) => r.effectId)).toEqual([118]);
  });

  it("buildFmRows: empty reference lists only exotics", () => {
    const rows = buildFmRows({
      reference: "",
      effects: [e(118, 3)],
      stocks: [],
    });
    expect(rows).toEqual([
      expect.objectContaining({ effectId: 118, kind: "exo", modif: 3 }),
    ]);
  });

  it("buildFmRows: value exactly at max and min has dash", () => {
    const at = (v: number) =>
      buildFmRows({
        reference: ref([118, 3, 8]),
        effects: [e(118, v)],
        stocks: [],
      })[0]?.modif;
    expect(at(3)).toBeNull();
    expect(at(8)).toBeNull();
    expect(at(9)).toBe(1);
    expect(at(2)).toBe(-1);
  });

  it("buildFmRows: reference entry without max uses min as fixed value", () => {
    const [row] = buildFmRows({
      reference: "76#3",
      effects: [e(118, 1)],
      stocks: [],
    });
    expect(row).toMatchObject({ min: 3, max: 3, modif: -2 });
  });
});

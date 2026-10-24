import { expect, it } from "vitest";

import {
  groupOfEffect,
  HDV_GROUPS,
  setsForTemplates,
} from "../../src/hdv/groups";
import { buildModelIndex } from "../../src/hdv/models";
import { REAL_LANG } from "./helpers";

const ids = (id: string): readonly number[] =>
  HDV_GROUPS.find((g) => g.id === id)?.effectIds ?? [];

it("groups: five sections in UI order", () => {
  expect(HDV_GROUPS.map((g) => g.id)).toEqual([
    "main",
    "secondary",
    "damage",
    "resistance",
    "sets",
  ]);
  expect(ids("sets")).toEqual([]);
});

it("groups: main and secondary characteristics", () => {
  expect(ids("main")).toEqual([
    125, 124, 118, 126, 123, 119, 111, 128, 117, 182, 174, 176, 158,
  ]);
  expect(ids("secondary")).toEqual([115, 178, 220, 225, 226, 160, 161]);
});

it("groups: damage includes weapon damage and steals 91 to 100", () => {
  expect(ids("damage")).toEqual([
    112, 138, 142, 165, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100,
  ]);
});

it("groups: fixed resistances keep their own element order", () => {
  const res = ids("resistance");
  expect(res.slice(0, 5)).toEqual([210, 211, 212, 213, 214]);
  // 240 fuego, 241 neutra, 242 tierra, 243 agua, 244 aire.
  expect(res.slice(5, 10)).toEqual([240, 241, 242, 243, 244]);
  expect(res.slice(10)).toEqual([
    250, 251, 252, 253, 254, 260, 261, 262, 263, 264,
  ]);
});

it("groups: no effect belongs to two groups", () => {
  const all = HDV_GROUPS.flatMap((g) => [...g.effectIds]);
  expect(new Set(all).size).toBe(all.length);
  expect(groupOfEffect(125)).toBe("main");
  expect(groupOfEffect(243)).toBe("resistance");
  expect(groupOfEffect(95)).toBe("damage");
  expect(groupOfEffect(1)).toBeNull();
});

it("groups: sets of the current category sorted by name", () => {
  const index = buildModelIndex(REAL_LANG, [1, 2, 4, 10]);
  const models = [1, 2, 4, 10].flatMap((t) => index.forType(t));
  const sets = setsForTemplates(REAL_LANG, models);
  expect(sets.map((s) => s.id)).toEqual([53, 3, 1, 4, 5, 2, 57]);
  expect(sets.find((s) => s.id === 1)?.name).toBe("Set del Jalató");
  expect(setsForTemplates(REAL_LANG, [])).toEqual([]);
});

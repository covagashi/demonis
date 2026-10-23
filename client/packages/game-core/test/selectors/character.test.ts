import { describe, expect, it } from "vitest";

import type { LangData } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import {
  firstFreeSpellPosition,
  selectCharacterSheet,
  selectSpellBook,
  selectSpellDetail,
} from "../../src/selectors/character";
import type { SessionState } from "../../src/state/types";
import { packet, worldState } from "../helpers";

/** Valores reales de `assets-out/lang/es` (clase 8 Yopuka, hechizo 141 y efecto 99). */
const LANG: LangData = {
  classes: {
    G: {
      "8": {
        sn: "Yopuka",
        s: [141, 142],
        b10: [
          [0, 1],
          [100, 2],
        ],
        b11: [[0, 1]],
        b12: [[0, 3]],
        b13: [[0, 1]],
        b14: [[0, 1]],
        b15: [[0, 1]],
      },
    },
  },
  effects: { E: { "99": { d: "Daños: #1{~1~2 a }#2 (fuego)" } } },
  spells: {
    S: {
      "141": {
        n: "Presión",
        d: "Daños de tierra.",
        i: { b: 1, bc: [7158042, 8341248, 16777215, 2039581], up: 141 },
        l1: [
          [[99, 9, 11, null, 0, 0, "", "1d3+8"]],
          [[99, 11, 13, null, 0, 0, "", "1d3+10"]],
          4,
          1,
          7,
          30,
          100,
          false,
          true,
          false,
          true,
          0,
          0,
          2,
          0,
          "",
          [],
          [],
          1,
          false,
        ],
        l2: [
          [],
          [],
          4,
          1,
          8,
          30,
          100,
          false,
          true,
          false,
          true,
          0,
          0,
          2,
          0,
          "",
          [],
          [],
          50,
          false,
        ],
      },
      "142": {
        n: "Salto",
        d: "",
        i: { up: 142 },
        l1: [
          [],
          [],
          5,
          1,
          5,
          0,
          0,
          false,
          true,
          false,
          true,
          0,
          0,
          0,
          0,
          "",
          [],
          [],
          3,
          false,
        ],
      },
    },
  },
};

/** `As` con fuerza base 100 y total 164; PA 6 y PM 3. */
function asLine(capital: number, spellPoints: number): string {
  const blocks = Array.from({ length: 42 }, () => "0,0,0,0,0");
  blocks[0] = "6,0,0,0,6";
  blocks[1] = "3,0,0,0,3";
  blocks[2] = "100,64,0,0,164";
  return `As5,0,10|0|${capital}|${spellPoints}|0~0,0,1,0,0,0|50,60|10000,10000|0|100|${blocks.join("|")}|`;
}

function world(
  capital: number,
  spellPoints: number,
  classId: number,
  level: number,
): SessionState {
  let s = worldState();
  s = reduce(s, packet(asLine(capital, spellPoints)), 0);
  s = reduce(s, packet("SL141~1~2;142~1~_"), 0);
  if (s.character === null) throw new Error("sin personaje");
  return { ...s, character: { ...s.character, classId, level } };
}

describe("selectCharacterSheet", () => {
  it("is null before the first As", () => {
    expect(selectCharacterSheet(worldState(), LANG)).toBeNull();
  });

  it("reads the six characteristics with base, bonus and next cost", () => {
    const sheet = selectCharacterSheet(world(7, 1, 8, 60), LANG);
    expect(sheet?.rows).toHaveLength(6);
    expect(sheet?.rows[0]).toMatchObject({
      statId: 10,
      base: 100,
      bonus: 64,
      total: 164,
      nextCost: 2,
    });
    expect(sheet?.capital).toBe(7);
    expect(sheet?.className).toBe("Yopuka");
  });

  it("has no tiers for the modern classes", () => {
    const sheet = selectCharacterSheet(world(7, 1, 22, 60), LANG);
    expect(sheet?.rows[0]?.tiers).toBeNull();
    expect(sheet?.rows[0]?.nextCost).toBeNull();
  });
});

describe("selectSpellBook", () => {
  it("lists class spells with levels, bar position and upgrade checks", () => {
    const book = selectSpellBook(world(0, 1, 8, 60), LANG);
    expect(book?.rows.map((r) => r.name)).toEqual(["Presión", "Salto"]);
    expect(book?.rows[0]).toMatchObject({
      level: 1,
      barPosition: 2,
      ap: 4,
      upgrade: { ok: true, cost: 1, nextLevel: 2 },
    });
    expect(book?.rows[1]?.barPosition).toBeNull();
    // Fondo del icono: los dos primeros colores de `i.bc` (maqueta v9, `tools/spells.py`).
    expect(book?.rows[0]?.iconColors).toEqual([7158042, 8341248]);
    expect(book?.rows[1]?.iconColors ?? null).toBeNull();
  });

  it("blocks the upgrade by points, level and automatic classes", () => {
    const noPoints = selectSpellBook(world(0, 0, 8, 60), LANG);
    expect(noPoints?.rows[0]?.upgrade).toMatchObject({
      ok: false,
      reason: "points",
    });
    const lowLevel = selectSpellBook(world(0, 5, 8, 10), LANG);
    expect(lowLevel?.rows[0]?.upgrade).toMatchObject({
      ok: false,
      reason: "level",
      need: 50,
    });
    const modern = selectSpellBook(world(0, 5, 22, 60), LANG);
    expect(modern?.rows[0]?.upgrade).toMatchObject({
      ok: false,
      reason: "automatic",
    });
  });

  it("finds the first free bar position", () => {
    expect(firstFreeSpellPosition(world(0, 0, 8, 60))).toBe(1);
  });
});

describe("selectSpellDetail", () => {
  it("formats effects, critical effects and numbers of a level", () => {
    const d = selectSpellDetail(LANG, 141, 1);
    expect(d).toMatchObject({
      ap: 4,
      poMin: 1,
      poMax: 7,
      critical: 30,
      fail: 100,
      needLos: true,
    });
    expect(d?.effects).toEqual(["Daños: 9 a 11 (fuego)"]);
    expect(d?.criticalEffects).toEqual(["Daños: 11 a 13 (fuego)"]);
    expect(selectSpellDetail(LANG, 141, 7)).toBeNull();
    expect(selectSpellDetail(LANG, 999, 1)).toBeNull();
  });
});

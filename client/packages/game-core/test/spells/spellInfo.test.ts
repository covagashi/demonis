import { describe, expect, it } from "vitest";

import type { LangData } from "../../src/lang/types";
import { spellGrade } from "../../src/rules/spellCast";
import { selectSpellDetail } from "../../src/selectors/character";
import { spellName } from "../../src/selectors/fightNames";
import {
  type ModernSpellCatalog,
  modernCatalogOf,
  parseModernSpellCatalog,
  spellInfo,
  withModernSpells,
} from "../../src/spells/spellInfo";

// Fila de grado del loader (formato `lang.spells.S[id].l<n>`): Explobombe, rango 1.
const ROW = [
  [[99, 13, 15, 0, 0, 0, "", null]],
  [[99, 13, 15, 0, 0, 0, "", null]],
  2,
  1,
  6,
  0,
  0,
  false,
  true,
  false,
  false,
  21,
  2,
  1,
  0,
  "Pa",
  [],
  [],
  1,
  false,
  1,
];

const MODERN: ModernSpellCatalog = {
  schema: 1,
  classes: {
    "21": {
      assetKey: "roublard",
      name: "Roublard",
      role: "Bombes - placement",
      spells: [21001],
    },
  },
  spells: {
    "21001": {
      classId: 21,
      order: 0,
      name: "Explobombe",
      description: "Pose une Bombe.",
      icon: "demonis/modern/icons/roublard/explobombe.webp",
      ranks: [
        {
          rank: 1,
          minLevel: 1,
          ap: 2,
          rangeMin: 1,
          rangeMax: 6,
          effects: ["Daños: 13 a 15 (fuego)"],
          criticalEffects: ["Daños: 13 a 15 (fuego)"],
          row: ROW,
        },
      ],
    },
  },
};

const LANG: LangData = {
  spells: {
    S: {
      "161": {
        n: "Flecha mágica",
        d: "Daña a distancia.",
        i: { up: 161 },
        l1: [
          [[99, 9, 11, null, 0, 0, "", "1d3+8"]],
          [],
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
          "Pa",
          [],
          [],
          1,
          false,
        ],
      },
    },
  },
  effects: { E: { "99": { d: "Daños: #1{~1~2 a }#2 (fuego)" } } },
};

describe("spellInfo", () => {
  it("spellInfo falls back to modern catalog", () => {
    // del lang cuando está ahí
    const lang = spellInfo(161, LANG, MODERN);
    expect(lang.source).toBe("lang");
    expect(lang.name).toBe("Flecha mágica");
    expect(lang.icon).toEqual({ kind: "atlas", iconId: 161 });
    expect(lang.levels[0]?.effects).toEqual(["Daños: 9 a 11 (fuego)"]);

    // del catálogo moderno cuando el lang no lo trae
    const modern = spellInfo(21001, LANG, MODERN);
    expect(modern).toMatchObject({
      id: 21001,
      name: "Explobombe",
      description: "Pose une Bombe.",
      icon: {
        kind: "file",
        path: "demonis/modern/icons/roublard/explobombe.webp",
      },
      source: "modern",
      classId: 21,
    });
    expect(modern.levels).toEqual([
      {
        level: 1,
        minLevel: 1,
        ap: 2,
        rangeMin: 1,
        rangeMax: 6,
        effects: ["Daños: 13 a 15 (fuego)"],
        criticalEffects: ["Daños: 13 a 15 (fuego)"],
      },
    ]);

    // ni en uno ni en otro, ni sin catálogo
    expect(spellInfo(99999, LANG, MODERN)).toMatchObject({
      name: "Hechizo 99999",
      icon: null,
      levels: [],
      source: "unknown",
    });
    expect(spellInfo(21001, LANG, null).name).toBe("Hechizo 21001");
  });

  it("the catalog hung from the lang reaches grades, details and fight names", () => {
    expect(parseModernSpellCatalog({ schema: 2 })).toBeNull();
    const lang = withModernSpells(LANG, MODERN);
    expect(modernCatalogOf(lang)).toBe(MODERN);
    expect(modernCatalogOf(LANG)).toBeNull();
    expect(spellGrade(lang, 21001, 1)).toMatchObject({
      ap: 2,
      poMin: 1,
      poMax: 6,
      needLos: true,
      perTurn: 2,
      minLevel: 1,
    });
    expect(spellGrade(LANG, 21001, 1)).toBeNull();
    expect(selectSpellDetail(lang, 21001, 1)).toMatchObject({
      description: "Pose une Bombe.",
      ap: 2,
      effects: ["Daños: 13 a 15 (fuego)"],
    });
    expect(spellName(lang, 21001)).toBe("Explobombe");
    expect(spellName(LANG, 21001)).toBe("hechizo 21001");
  });
});

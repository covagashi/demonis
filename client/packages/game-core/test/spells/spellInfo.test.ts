import { describe, expect, it } from "vitest";

import type { LangData } from "../../src/lang/types";
import { spellGrade } from "../../src/rules/spellCast";
import { selectSpellDetail } from "../../src/selectors/character";
import { spellName } from "../../src/selectors/fightNames";
import {
  gladiatroolSpellsOf,
  type ModernSpellCatalog,
  modernCatalogOf,
  parseGladiatroolSpells,
  parseModernSpellCatalog,
  spellInfo,
  spellLevelRow,
  withGladiatroolSpells,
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

// Entrada de `gladiatrool/spells.json` (formato `lang.spells`): Bénédiction Osamodas, ids 30000+.
const GLADIA = {
  "30000": {
    n: "Bénédiction Osamodas",
    d: "Tous les alliés gagnent des PA.",
    i: { up: 221 },
    l1: ROW,
  },
};

describe("spellInfo", () => {
  it("spellInfo resolves gladiatrool spell 30000", () => {
    expect(parseGladiatroolSpells({ x: {} })).toBeNull();
    const lang = withGladiatroolSpells(LANG, GLADIA);
    expect(gladiatroolSpellsOf(lang)).toBe(GLADIA);
    expect(gladiatroolSpellsOf(LANG)).toBeNull();
    const info = spellInfo(30000, lang, MODERN);
    expect(info).toMatchObject({
      id: 30000,
      name: "Bénédiction Osamodas",
      description: "Tous les alliés gagnent des PA.",
      icon: { kind: "atlas", iconId: 221 },
      source: "gladiatrool",
      classId: null,
    });
    expect(info.levels[0]).toMatchObject({ level: 1, ap: 2, rangeMax: 6 });
    expect(info.levels[0]?.effects).toEqual(["Daños: 13 a 15 (fuego)"]);
    expect(spellLevelRow(30000, 1, lang)).toBe(ROW);
    // lang y catálogo moderno mandan sobre Gladiatrool; sin catálogo, «Hechizo <id>»
    expect(spellInfo(161, lang, MODERN).source).toBe("lang");
    expect(spellInfo(21001, lang, MODERN).source).toBe("modern");
    expect(spellInfo(30000, LANG, MODERN).source).toBe("unknown");
  });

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

  // Sprint 56 (T2): la barra de hechizos pide el nombre en cada estado nuevo; formatear los efectos
  // de los seis grados solo para eso se llevaba el 9 % de la CPU del combate.
  it("spellName resolves the same name without formatting effects", () => {
    let effectReads = 0;
    const counting = (lang: LangData): LangData =>
      Object.defineProperty({ ...lang }, "effects", {
        get: () => {
          effectReads += 1;
          return LANG.effects;
        },
        enumerable: true,
      });
    const both = withGladiatroolSpells(
      withModernSpells(LANG, MODERN),
      parseGladiatroolSpells(GLADIA),
    );
    const lang = counting(both);
    expect(spellName(lang, 161)).toBe("Flecha mágica");
    expect(spellName(lang, 21001)).toBe("Explobombe");
    expect(spellName(lang, 30000)).toBe("Bénédiction Osamodas");
    expect(spellName(lang, 99999)).toBe("hechizo 99999");
    const unnamed = counting({ spells: { S: { "7": { n: "" } } } });
    expect(spellName(unnamed, 7)).toBe("hechizo 7");
    expect(effectReads).toBe(0);
  });
});

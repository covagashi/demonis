import type { ItemInstance } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import {
  craftableCount,
  matchRecipe,
  recipesForSkill,
} from "../../src/craft/recipes";
import type { LangData } from "../../src/lang/types";

/**
 * Valores reales de `assets-out/lang/es/{skills,crafts}.json` (VERIFICADO el 23-oct-2026):
 * habilidad 27 «Cocer pan» (oficio 25), receta 468 Pan de Amakna = harina 285 + agua 311.
 * La lista de recetas de una habilidad es `cl` (el campo `c` es una condición).
 */
const LANG: LangData = {
  skills: {
    SK: {
      "27": { c: "J?V:-", cl: [468, 520, 9001], d: "Cocer pan", io: 22, j: 25 },
      "109": { c: "J?V:-", cl: [993], d: "Hacer caramelos", io: 22, j: 25 },
    },
  },
  crafts: {
    CR: {
      "468": [
        [285, 1],
        [311, 1],
      ],
      "520": [
        [285, 2],
        [311, 1],
        [289, 1],
      ],
      "993": [[400, 3]],
    },
  },
};

const stack = (
  guid: number,
  templateId: number,
  quantity: number,
): [number, ItemInstance] => [
  guid,
  {
    guid,
    templateId,
    quantity,
    position: -1,
    effects: [],
    rarity: { raw: 100, tier: 0 },
    raw: "",
  },
];

describe("recipesForSkill", () => {
  it("recipesForSkill: bakery skill lists bread", () => {
    const recipes = recipesForSkill(27, LANG);
    expect(recipes.map((r) => r.resultId)).toEqual([468, 520]);
    expect(recipes[0]).toEqual({
      resultId: 468,
      ingredients: [
        { templateId: 285, quantity: 1 },
        { templateId: 311, quantity: 1 },
      ],
    });
  });

  it("filters by workshop slots", () => {
    expect(recipesForSkill(27, LANG, 2).map((r) => r.resultId)).toEqual([468]);
    expect(recipesForSkill(27, LANG, 3).map((r) => r.resultId)).toEqual([
      468, 520,
    ]);
  });

  it("returns nothing for unknown skills or empty lang", () => {
    expect(recipesForSkill(999, LANG)).toEqual([]);
    expect(recipesForSkill(27, {})).toEqual([]);
  });
});

describe("matchRecipe", () => {
  it("matchRecipe: exact ingredients only", () => {
    const exact = new Map([
      [285, 1],
      [311, 1],
    ]);
    expect(matchRecipe(exact, LANG, 27)).toBe(468);
    // Falta un ingrediente, sobra uno o la cantidad no coincide.
    expect(matchRecipe(new Map([[285, 1]]), LANG, 27)).toBeNull();
    expect(
      matchRecipe(
        new Map([
          [285, 1],
          [311, 1],
          [289, 1],
        ]),
        LANG,
        27,
      ),
    ).toBeNull();
    expect(
      matchRecipe(
        new Map([
          [285, 2],
          [311, 1],
        ]),
        LANG,
        27,
      ),
    ).toBeNull();
    expect(matchRecipe(new Map(), LANG, 27)).toBeNull();
  });

  it("restricts to the skill when given", () => {
    expect(matchRecipe(new Map([[400, 3]]), LANG, 27)).toBeNull();
    expect(matchRecipe(new Map([[400, 3]]), LANG, 109)).toBe(993);
  });
});

describe("craftableCount", () => {
  it("craftableCount: limited by scarcest ingredient", () => {
    const [bread] = recipesForSkill(27, LANG);
    if (bread === undefined) throw new Error("sin receta");
    const inventory = new Map([
      stack(1, 285, 10),
      stack(2, 311, 3),
      stack(3, 311, 2),
    ]);
    // Agua repartida en dos pilas: 5 en total; harina: 10. Manda el agua.
    expect(craftableCount(bread, inventory)).toBe(5);
    expect(craftableCount(bread, new Map([stack(1, 285, 10)]))).toBe(0);
  });

  it("divides by the ingredient quantity", () => {
    const recipe = recipesForSkill(27, LANG)[1];
    if (recipe === undefined) throw new Error("sin receta");
    const inventory = new Map([
      stack(1, 285, 5),
      stack(2, 311, 9),
      stack(3, 289, 9),
    ]);
    expect(craftableCount(recipe, inventory)).toBe(2);
  });
});

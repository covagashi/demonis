import { describe, expect, it } from "vitest";

import { classGfx } from "../../src/data/classLook";
import {
  MODERN_CLASSES,
  modernClassById,
  resolvePlayerGfx,
  SPELL_CLIP_ENTITIES,
} from "../../src/data/modernClasses";

/**
 * Tabla del servidor: `feature/modernclass/ModernClassVisualRegistry.java:11-49` (constantes) y
 * `:54-72` (`resolvePlayerGfxId`, `sex == 1` es mujer). Copiada a mano, no desde `MODERN_CLASSES`.
 */
const SERVER: readonly [classId: number, sex: number, gfx: number][] = [
  [21, 0, 31405],
  [21, 1, 31407],
  [22, 0, 31437],
  [22, 1, 31438],
  [23, 0, 31663],
  [23, 1, 31664],
  [24, 0, 33179],
  [24, 1, 33180],
  [25, 0, 33285],
  [25, 1, 33286],
  [26, 0, 33498],
  [26, 1, 33499],
  [27, 0, 33221],
  [27, 1, 33633],
];

describe("modernClasses", () => {
  it.each(SERVER)(
    "resolvePlayerGfx matches server table: class %i sex %i -> %i",
    (classId, sex, gfx) => {
      expect(resolvePlayerGfx(classId, sex, -1)).toBe(gfx);
      expect(classGfx(classId, sex)).toBe(gfx);
    },
  );

  it("resolvePlayerGfx returns the fallback for non modern classes and treats sex != 1 as male", () => {
    expect(resolvePlayerGfx(8, 0, 80)).toBe(80);
    expect(resolvePlayerGfx(12, 1, 121)).toBe(121);
    expect(resolvePlayerGfx(20, 0, 7)).toBe(7);
    expect(resolvePlayerGfx(28, 1, 7)).toBe(7);
    expect(resolvePlayerGfx(21, 2, -1)).toBe(31405);
  });

  it("asset keys, visual fallback classes and entities match the server registry", () => {
    expect(
      MODERN_CLASSES.map((c) => [c.id, c.assetKey, c.visualFallbackClass]),
    ).toEqual([
      [21, "roublard", 4],
      [22, "zobal", 11],
      [23, "steamer", 3],
      [24, "eliotrope", 5],
      [25, "huppermage", 1],
      [26, "ouginak", 6],
      [27, "forgelance", 8],
    ]);
    expect(modernClassById(21)?.entities).toEqual({
      roublabot: 31519,
      bombWater: 31561,
      bombFire: 31562,
      bombAir: 31563,
      bombEarth: 32865,
    });
    expect(modernClassById(23)?.entities).toEqual({
      tactirelle: 31926,
      gardienne: 31928,
      harponneuse: 31930,
    });
    expect(modernClassById(27)?.entities).toEqual({ spear: 37139 });
    const all = MODERN_CLASSES.flatMap((c) => Object.values(c.entities));
    // 11 sprites (con los 14 cuerpos, los 25 SWF de `clips/sprites`) y 5 clips de hechizo
    expect(all).toHaveLength(16);
    expect(all.filter((g) => SPELL_CLIP_ENTITIES.has(g))).toEqual([
      33092, 33405, 33406, 33407, 33408,
    ]);
  });
});

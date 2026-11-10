import { describe, expect, it } from "vitest";

import {
  describeItemConditions,
  describeWeaponStats,
} from "../../src/items/conditions";
import type { LangData } from "../../src/lang/types";

// Textos del lang es (`assets-out/lang/es/lang.json`) y plantillas reales (40, Espadita de Maderucha).
const LANG = {
  lang: {
    ITEM_CHARACTERISTICS:
      "Fuerza, Fuerza de base, Vitalidad, Vitalidad de base, Agilidad, Agilidad de base, Inteligencia, Inteligencia de base, Sabiduría, Sabiduría de Base, Suerte , Suerte de Base, Alineación, Clase, Nivel de oficio, Oficio actual, Apariencia, Alineación, Nombre, Actitud, Objeto, Sexo, Matrimonio, Nivel, Kamas, Don, Especialidad, Alineación, Nivel de alineación, Grado, Abonado, PM, Mano, Estado, PM, PA,Criatura",
    LEVEL: "Nivel",
    ITEM_NO: "no",
    ITEM_OR: "o",
    AND: "y",
    MALE: "Hombre",
    FEMELE: "Mujer",
    ITEM_DO_POSSESS: "Poseer el objeto '%1'",
    ITEM_AP: "PA: %1",
    ITEM_RANGE: "Alcance: %1",
    TO_RANGE: "a",
    ITEM_CRITICAL_BONUS: "Bonificación golpes críticos: %1",
    ITEM_CRITICAL: "Crítico: 1/%1",
    ITEM_MISS: "Fracaso: 1/%1",
  },
  items: {
    I: {
      u: {
        "40": {
          n: "Espadita de Maderucha",
          c: "CS>4",
          e: [5, 4, 1, 1, 50, 30, false, false],
        },
        "41": { n: "Anillo", c: "(PL>20|PS=1)&PO=40&Sc!30" },
        "42": { n: "Pan" },
      },
    },
  },
} as unknown as LangData;

describe("describeItemConditions (H48)", () => {
  it("translates codes, operators, and/or and named values", () => {
    expect(describeItemConditions(LANG, 40)).toEqual(["Fuerza > 4"]);
    expect(describeItemConditions(LANG, 41)).toEqual([
      "Nivel > 20",
      "o Sexo = Mujer",
      "y Poseer el objeto 'Espadita de Maderucha'",
    ]);
    expect(describeItemConditions(LANG, 42)).toEqual([]);
  });

  it("describes weapon characteristics like Item.as", () => {
    expect(describeWeaponStats(LANG, 40)).toEqual([
      "PA: 4",
      "Alcance: 1 a 1",
      "Bonificación golpes críticos: +5",
      "Crítico: 1/50 - Fracaso: 1/30",
    ]);
    expect(describeWeaponStats(LANG, 42)).toEqual([]);
  });
});

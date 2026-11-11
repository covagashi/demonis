import { describe, expect, it } from "vitest";

import { describeItemEffects, formatEffect } from "../../src/items/effectText";
import type { LangData } from "../../src/lang/types";

/** Plantillas copiadas de `assets-out/lang/es/effects.json` (VERIFICADO el 23-oct-2026). */
const LANG: LangData = {
  effects: {
    E: {
      "10": { d: "Permite utilizar el emoticono #3" },
      "111": { d: "+#1{~1~2 a }#2 PA" },
      "112": { d: "+#1{~1~2 a }#2 a los daños" },
      "118": { d: "+#1{~1~2 a }#2 a la fuerza" },
    },
  },
  itemstats: {
    ISTA: {
      // Plantilla 10: fuerza 10 a 20 (0xa..0x14) y daños hasta 20.
      "10": "76#a#14#0,70#14#0#0",
      // Plantilla 11: PA +1 con p2 y p3 vacíos.
      "11": "6f#1###0d0+1",
    },
  },
};

describe("effect text", () => {
  it("formats effect pattern with optional range", () => {
    const t = "+#1{~1~2 a }#2 de dommages";
    expect(formatEffect(t, [12])).toBe("+12 de dommages");
    expect(formatEffect(t, [3, 7])).toBe("+3 a 7 de dommages");
    expect(
      formatEffect("Permet d'utiliser l'emoticon #3", [
        undefined,
        undefined,
        "Saludar",
      ]),
    ).toBe("Permet d'utiliser l'emoticon Saludar");
  });

  it("deletes absent parameters and keeps literal text", () => {
    expect(formatEffect("PM: #1 y #2", [4])).toBe("PM: 4 y ");
    expect(formatEffect("sin parámetros", [])).toBe("sin parámetros");
    expect(formatEffect("x[1]y", [5, 6])).toBe("x6 y");
  });

  it("treats zero p2 as absent on instances", () => {
    const [fx] = describeItemEffects(
      {
        templateId: 99,
        effects: [{ id: 0x70, p1: 12, p2: 0, p3: 0, dice: "0d0+0" }],
      },
      LANG,
    );
    expect(fx?.text).toBe("+12 a los daños");
    const ranged = describeItemEffects(
      { templateId: 99, effects: [{ id: 0x70, p1: 3, p2: 7 }] },
      LANG,
    );
    expect(ranged[0]?.text).toBe("+3 a 7 a los daños");
  });

  it("treats zero parameters as absent on templates", () => {
    const fx = describeItemEffects(
      { templateId: 11, effects: [] },
      LANG,
      "template",
    );
    expect(fx.map((e) => e.text)).toEqual(["+1 PA"]);
  });

  it("marks over and exo effects", () => {
    const item = {
      templateId: 10,
      effects: [
        { id: 0x76, p1: 70 }, // por encima de 20
        { id: 0x70, p1: 25 }, // por encima de 20
        { id: 0x6f, p1: 1 }, // la plantilla no lo tiene
        { id: 0x70, p1: 20 }, // en el máximo
      ],
    };
    const kinds = describeItemEffects(item, LANG).map((e) => e.kind);
    expect(kinds).toEqual(["over", "over", "exo", "normal"]);
  });

  it("skips effects without a lang pattern", () => {
    const fx = describeItemEffects(
      { templateId: 12, effects: [{ id: 0x9999, p1: 1 }] },
      LANG,
    );
    expect(fx).toEqual([]);
  });
});

describe("efectos null (E10)", () => {
  it("omite los efectos cuya plantilla es 'null' (971 a 974 de un objeto vivo)", () => {
    const lang: LangData = {
      effects: {
        E: {
          "111": { d: "+#1 PA" },
          "971": { d: "null" },
          "974": { d: "null" },
        },
      },
    };
    const out = describeItemEffects(
      {
        templateId: 1,
        effects: [
          { id: 111, p1: 1 },
          { id: 971, p3: 1 },
          { id: 974, p3: 3 },
        ],
      },
      lang,
    );
    expect(out.map((e) => e.text)).toEqual(["+1 PA"]);
  });
});

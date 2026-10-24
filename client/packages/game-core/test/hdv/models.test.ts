import { expect, it } from "vitest";

import { normalizeName } from "../../src/exchange/batch";
import { buildModelIndex } from "../../src/hdv/models";
import { fx, makeLang, REAL_LANG } from "./helpers";

it("buildModelIndex: natMax uses max when positive", () => {
  const lang = makeLang([
    {
      id: 1,
      name: "Anillo",
      level: 5,
      stats: [fx(118, 3, 9), fx(125, 10, 0), fx(111, 0, 0)],
    },
  ]);
  const model = buildModelIndex(lang, [1]).get(1);
  expect(model?.refs.get(118)).toEqual({ min: 3, max: 9, natMax: 9 });
  // Sin máximo, el máximo natural es el mínimo.
  expect(model?.refs.get(125)).toEqual({ min: 10, max: 0, natMax: 10 });
  expect(model?.refs.get(111)).toEqual({ min: 0, max: 0, natMax: 0 });
});

it("buildModelIndex: duplicated effect keeps highest", () => {
  const lang = makeLang([
    {
      id: 1,
      name: "Arco",
      level: 5,
      stats: [fx(118, 20, 30), fx(118, 1, 5), fx(118, 8, 0)],
    },
  ]);
  const model = buildModelIndex(lang, [1]).get(1);
  expect(model?.refs.size).toBe(1);
  expect(model?.refs.get(118)?.natMax).toBe(30);
  // La entrada que se conserva es la completa del mayor, no una mezcla.
  expect(model?.refs.get(118)).toEqual({ min: 20, max: 30, natMax: 30 });
  // Datos reales: la Raíz Kyerda Unida repite el efecto 100.
  const real = buildModelIndex(REAL_LANG, [4]).get(7176);
  expect(real?.refs.get(100)?.natMax).toBe(16);
  expect(real?.refs.get(125)?.natMax).toBe(250);
});

it("buildModelIndex: nameKey strips accents", () => {
  const lang = makeLang([
    { id: 1, name: "Árbol de Ébano Ñandú", level: 1 },
    { id: 2, name: "Cetro del Minotot", level: 1 },
  ]);
  const index = buildModelIndex(lang, [1]);
  expect(index.get(1)?.nameKey).toBe("arbol de ebano nandu");
  expect(index.get(1)?.name).toBe("Árbol de Ébano Ñandú");
  expect(index.get(2)?.nameKey).toBe("cetro del minotot");
  expect(normalizeName("Pequeño Amuleto del Búho")).toBe(
    "pequeno amuleto del buho",
  );
  expect(buildModelIndex(REAL_LANG, [1]).get(39)?.nameKey).toBe(
    "pequeno amuleto del buho",
  );
});

it("buildModelIndex: same output twice", () => {
  const types = [1, 2, 4, 10];
  const a = buildModelIndex(REAL_LANG, types);
  const b = buildModelIndex(REAL_LANG, types);
  const dump = (index: ReturnType<typeof buildModelIndex>) =>
    types.map((t) =>
      index.forType(t).map((m) => ({ ...m, refs: [...m.refs.entries()] })),
    );
  expect(dump(a)).toEqual(dump(b));
  // La caché devuelve los mismos objetos en la segunda lectura.
  expect(a.forType(1)).toBe(a.forType(1));
  expect(a.get(39)).toBe(a.forType(1).find((m) => m.id === 39));
});

it("buildModelIndex: reads level, type, set and conditions", () => {
  const index = buildModelIndex(REAL_LANG, [1, 4]);
  const kaiser = index.get(8275);
  expect(kaiser?.level).toBe(151);
  expect(kaiser?.type).toBe(4);
  expect(kaiser?.setId).toBe(57);
  expect(index.get(2425)?.setId).toBe(1);
  expect(index.get(39)?.setId).toBeNull();
  expect(index.get(39)?.conditions).toBe("");
  const lang = makeLang([
    { id: 5, name: "X", level: 3, conditions: "CS>10&CV>20" },
  ]);
  expect(buildModelIndex(lang, [1]).get(5)?.conditions).toBe("CS>10&CV>20");
});

it("buildModelIndex: forType lists only that type by id and get ignores unknown ids", () => {
  const lang = makeLang([
    { id: 9, name: "B", level: 1, type: 2 },
    { id: 3, name: "A", level: 1, type: 1 },
    { id: 7, name: "C", level: 1, type: 1 },
    { id: 8, name: "D", level: 1, type: 99 },
  ]);
  const index = buildModelIndex(lang, [1, 2]);
  expect(index.forType(1).map((m) => m.id)).toEqual([3, 7]);
  expect(index.forType(2).map((m) => m.id)).toEqual([9]);
  expect(index.forType(99)).toEqual([]);
  expect(index.get(12345)).toBeUndefined();
});

it("buildModelIndex: malformed reference leaves the model without effects", () => {
  const lang = makeLang([{ id: 1, name: "Roto", level: 1, stats: ["zz#1#2"] }]);
  expect(buildModelIndex(lang, [1]).get(1)?.refs.size).toBe(0);
});

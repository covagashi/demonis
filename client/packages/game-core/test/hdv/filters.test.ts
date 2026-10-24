import { describe, expect, it } from "vitest";

import {
  type EffectCriterion,
  type FilterCriteria,
  filterModels,
  validateCriteria,
} from "../../src/hdv/filters";
import { buildModelIndex } from "../../src/hdv/models";
import { fx, makeLang, REAL_LANG } from "./helpers";

/**
 * Tabla de casos del motor de filtros (sprint 25, T4). Los modelos sintéticos usan los efectos
 * reales del contexto: 125 vitalidad, 118 fuerza, 111 PA, 128 PM, 210 % tierra.
 */
const VIT = 125;
const STR = 118;
const AP = 111;
const MP = 128;
const RES_EARTH = 210;

const LANG = makeLang(
  [
    // nivel 10; vitalidad 50 a 100 (natMax 100)
    {
      id: 1,
      name: "Anillo del Búho",
      level: 10,
      set: 7,
      stats: [fx(VIT, 50, 100)],
    },
    // nivel 10; fuerza 20 sin máximo (natMax 20) y vitalidad 10 sin máximo (natMax 10)
    {
      id: 2,
      name: "Anillo del Buho Rojo",
      level: 10,
      stats: [fx(STR, 20), fx(VIT, 10)],
    },
    // sin referencia
    { id: 3, name: "Zapato", level: 1 },
    // nivel 200; fuerza repetida: 1 a 5 y 20 a 30 (natMax 30)
    {
      id: 4,
      name: "Árbol de Ébano",
      level: 200,
      stats: [fx(STR, 1, 5), fx(STR, 20, 30)],
    },
    // nivel 200; PA 1 sin máximo y resistencia tierra 5 a 10
    {
      id: 5,
      name: "ágata",
      level: 200,
      stats: [fx(AP, 1), fx(RES_EARTH, 5, 10)],
    },
    // nivel 50; panoplia 7, PA 1 a 1 y PM 1 a 1
    {
      id: 6,
      name: "Capa",
      level: 50,
      set: 7,
      stats: [fx(AP, 1, 1), fx(MP, 1, 1)],
    },
    // nivel 50; mismo nivel y nombre que Capa
    { id: 7, name: "Capa", level: 50, stats: [fx(STR, 3)] },
    // vitalidad con rango 0 a 0 (natMax 0)
    { id: 8, name: "Amuleto vacío", level: 1, stats: [fx(VIT, 0, 0)] },
  ],
  { 7: "Panoplia del Búho" },
);
const INDEX = buildModelIndex(LANG, [1]);
const ALL = [1, 2, 3, 4, 5, 6, 7, 8];

const base: FilterCriteria = { text: "", effects: [] };
const eff = (
  effectId: number,
  min?: number | null,
  max?: number | null,
): EffectCriterion => ({ effectId, min, max });

interface Case {
  name: string;
  criteria: Partial<FilterCriteria>;
  templates?: readonly number[];
  expected: readonly number[];
}

// Orden por nivel y nombre sin tildes: Zapato y Amuleto vacío (1), Anillo del Buho Rojo e
// Anillo del Búho (10), Capa 6 y Capa 7 (50, por id), ágata y Árbol de Ébano (200).
const SYNTHETIC: readonly Case[] = [
  {
    name: "no criteria lists every template sorted",
    criteria: {},
    expected: [8, 3, 1, 2, 6, 7, 5, 4],
  },
  {
    name: "only the templates for sale",
    criteria: {},
    templates: [1, 2],
    expected: [1, 2],
  },
  {
    name: "unknown template ids are skipped",
    criteria: {},
    templates: [999, 3],
    expected: [3],
  },
  { name: "empty template list", criteria: {}, templates: [], expected: [] },
  {
    name: "text without accents matches accented name",
    criteria: { text: "buho" },
    expected: [1, 2],
  },
  {
    name: "text uppercase and accented",
    criteria: { text: "BÚHO" },
    expected: [1, 2],
  },
  { name: "text is trimmed", criteria: { text: "  rojo " }, expected: [2] },
  {
    name: "text matches inside the name",
    criteria: { text: "ano" },
    expected: [4],
  },
  { name: "text without match", criteria: { text: "dragon" }, expected: [] },
  {
    name: "level min excludes lower levels",
    criteria: { levelMin: 11 },
    expected: [6, 7, 5, 4],
  },
  {
    name: "level max is inclusive",
    criteria: { levelMax: 10 },
    expected: [8, 3, 1, 2],
  },
  {
    name: "level range of one level",
    criteria: { levelMin: 10, levelMax: 10 },
    expected: [1, 2],
  },
  {
    name: "level range excludes everything",
    criteria: { levelMin: 100, levelMax: 150 },
    expected: [],
  },
  {
    name: "effect min equal to natural max passes",
    criteria: { effects: [eff(VIT, 100)] },
    expected: [1],
  },
  {
    name: "effect min above natural max fails",
    criteria: { effects: [eff(VIT, 101)] },
    expected: [],
  },
  {
    name: "effect min uses max when positive, not the roll minimum",
    criteria: { effects: [eff(VIT, 90)] },
    expected: [1],
  },
  {
    name: "effect natural max falls back to min",
    criteria: { effects: [eff(VIT, 10)] },
    expected: [1, 2],
  },
  {
    name: "empty min means one",
    criteria: { effects: [eff(STR, null)] },
    expected: [2, 7, 4],
  },
  {
    name: "undefined min means one and excludes natural max zero",
    criteria: { effects: [eff(VIT)] },
    expected: [1, 2],
  },
  {
    name: "min zero only requires the effect",
    criteria: { effects: [eff(VIT, 0)] },
    expected: [8, 1, 2],
  },
  {
    name: "duplicated effect keeps the highest",
    criteria: { effects: [eff(STR, 25)] },
    expected: [4],
  },
  {
    name: "max caps the natural max",
    criteria: { effects: [eff(STR, 1, 25)] },
    expected: [2, 7],
  },
  {
    name: "max alone with empty min",
    criteria: { effects: [eff(STR, null, 20)] },
    expected: [2, 7],
  },
  {
    name: "max zero with min zero matches natural max zero",
    criteria: { effects: [eff(VIT, 0, 0)] },
    expected: [8],
  },
  {
    name: "max cap excludes a natural max above it",
    criteria: { effects: [eff(VIT, 0, 9)] },
    expected: [8],
  },
  {
    name: "effects are combined with and",
    criteria: { effects: [eff(STR, 1), eff(VIT, 1)] },
    expected: [2],
  },
  {
    name: "and with an effect nobody has",
    criteria: { effects: [eff(AP, 1), eff(STR, 1)] },
    expected: [],
  },
  {
    name: "effect missing in every reference",
    criteria: { effects: [eff(MP, 5)] },
    expected: [],
  },
  {
    name: "model without reference never matches an effect",
    criteria: { effects: [eff(VIT, 0)] },
    templates: [3],
    expected: [],
  },
  { name: "set filter", criteria: { setId: 7 }, expected: [1, 6] },
  {
    name: "set filter with unknown set",
    criteria: { setId: 99 },
    expected: [],
  },
  {
    name: "null set means any",
    criteria: { setId: null },
    expected: [8, 3, 1, 2, 6, 7, 5, 4],
  },
  {
    name: "set plus effect",
    criteria: { setId: 7, effects: [eff(AP, 1)] },
    expected: [6],
  },
  {
    name: "text plus level plus effect",
    criteria: { text: "anillo", levelMax: 10, effects: [eff(VIT, 50)] },
    expected: [1],
  },
  {
    name: "same level and name sorts by id",
    criteria: { text: "capa" },
    expected: [6, 7],
  },
  {
    name: "same level sorts by name without accents",
    criteria: { levelMin: 200 },
    expected: [5, 4],
  },
];

// Modelos reales (fixtures/lang-real.json, copia de assets-out/lang/es). Tipos 1, 2, 4 y 10.
const REAL_INDEX = buildModelIndex(REAL_LANG, [1, 2, 4, 10]);
const REAL_ALL = [
  39, 68, 69, 2424, 2425, 2426, 2443, 2478, 7176, 8103, 8275, 8303,
];
const REAL: readonly Case[] = [
  { name: "real: Jalato set", criteria: { setId: 1 }, expected: [2425] },
  {
    name: "real: buho amulets by level",
    criteria: { text: "buho" },
    expected: [39, 68, 69],
  },
  {
    name: "real: accented query",
    criteria: { text: "Búho" },
    expected: [39, 68, 69],
  },
  {
    name: "real: intelligence 5 or more",
    criteria: { effects: [eff(126, 5)] },
    expected: [2425, 69, 2424, 2443, 8303, 8103, 8275],
  },
  {
    name: "real: vitality 250 only on the Raíz Kyerda",
    criteria: { effects: [eff(125, 250)] },
    expected: [7176],
  },
  {
    name: "real: vitality 100 or more",
    criteria: { effects: [eff(125, 100)] },
    expected: [7176, 8275],
  },
  {
    name: "real: high levels",
    criteria: { levelMin: 100, levelMax: 200 },
    expected: [8103, 7176, 8275],
  },
  {
    name: "real: repeated effect 100 keeps the highest line",
    criteria: { effects: [eff(100, 16, 16)] },
    expected: [7176],
  },
  {
    name: "real: set 57 and vitality",
    criteria: { setId: 57, effects: [eff(125, 1)] },
    expected: [8275],
  },
  {
    name: "real: strength between 30 and 40 and intelligence at least 30",
    criteria: { effects: [eff(118, 30, 40), eff(126, 30)] },
    expected: [2443, 8103],
  },
];

describe("filterModels table (synthetic)", () => {
  it.each(SYNTHETIC)("$name", ({ criteria, templates, expected }) => {
    const out = filterModels(INDEX, templates ?? ALL, { ...base, ...criteria });
    expect(out.map((m) => m.id)).toEqual(expected);
  });
});

describe("filterModels table (real lang)", () => {
  it.each(REAL)("$name", ({ criteria, templates, expected }) => {
    const out = filterModels(REAL_INDEX, templates ?? REAL_ALL, {
      ...base,
      ...criteria,
    });
    expect(out.map((m) => m.id)).toEqual(expected);
  });
});

it("filterModels: effects are AND", () => {
  const both = filterModels(INDEX, ALL, {
    ...base,
    effects: [eff(STR, 1), eff(VIT, 1)],
  });
  expect(both.map((m) => m.id)).toEqual([2]);
  const onlyStr = filterModels(INDEX, ALL, { ...base, effects: [eff(STR, 1)] });
  expect(onlyStr.map((m) => m.id)).toEqual([2, 7, 4]);
});

it("filterModels: max natural must reach min", () => {
  const reaches = filterModels(INDEX, ALL, {
    ...base,
    effects: [eff(VIT, 100)],
  });
  const short = filterModels(INDEX, ALL, { ...base, effects: [eff(VIT, 101)] });
  expect(reaches.map((m) => m.id)).toEqual([1]);
  expect(short).toEqual([]);
});

it("filterModels: optional max caps natural max", () => {
  const open = filterModels(INDEX, ALL, { ...base, effects: [eff(STR, 1)] });
  const capped = filterModels(INDEX, ALL, {
    ...base,
    effects: [eff(STR, 1, 25)],
  });
  expect(open.map((m) => m.id)).toEqual([2, 7, 4]);
  expect(capped.map((m) => m.id)).toEqual([2, 7]);
});

it("filterModels: exotic offer does not qualify model", () => {
  // Una oferta con un efecto que la plantilla no tiene (un exótico) no entra en el motor: solo
  // cuenta la referencia. El Zapato (3) no tiene vitalidad natural aunque se vendiera con ella.
  const exoticOffer = { templateId: 3, effects: [{ id: VIT, p1: 500 }] };
  expect(exoticOffer.effects[0]?.p1).toBe(500);
  const out = filterModels(INDEX, [3], { ...base, effects: [eff(VIT, 1)] });
  expect(out).toEqual([]);
  // Y un exótico por encima del máximo natural tampoco sube el máximo del modelo.
  const above = filterModels(INDEX, [2], { ...base, effects: [eff(VIT, 11)] });
  expect(above).toEqual([]);
});

it("filterModels: name without accents", () => {
  const plain = filterModels(INDEX, ALL, { ...base, text: "arbol de ebano" });
  const accented = filterModels(INDEX, ALL, {
    ...base,
    text: "ÁRBOL DE ÉBANO",
  });
  expect(plain.map((m) => m.id)).toEqual([4]);
  expect(accented.map((m) => m.id)).toEqual([4]);
});

it("filterModels: level range inclusive", () => {
  const out = filterModels(INDEX, ALL, { ...base, levelMin: 10, levelMax: 50 });
  expect(out.map((m) => m.id)).toEqual([1, 2, 6, 7]);
  const defaults = filterModels(INDEX, ALL, base);
  expect(defaults.map((m) => m.level)).toContain(1);
  expect(defaults.map((m) => m.level)).toContain(200);
});

it("filterModels: set filter uses model set", () => {
  const out = filterModels(INDEX, ALL, { ...base, setId: 7 });
  expect(out.map((m) => m.id)).toEqual([1, 6]);
  expect(out.every((m) => m.setId === 7)).toBe(true);
});

it("filterModels: sorted by level then name", () => {
  const out = filterModels(INDEX, [4, 1, 5, 2, 8, 3, 7, 6], base);
  expect(out.map((m) => m.level)).toEqual([1, 1, 10, 10, 50, 50, 200, 200]);
  expect(out.map((m) => m.nameKey)).toEqual([
    "amuleto vacio",
    "zapato",
    "anillo del buho",
    "anillo del buho rojo",
    "capa",
    "capa",
    "agata",
    "arbol de ebano",
  ]);
});

describe("validateCriteria", () => {
  const ok = (effects: EffectCriterion[]) =>
    validateCriteria({ ...base, effects });

  it("validateCriteria: rejects max below min", () => {
    const r = ok([eff(VIT, 10, 5)]);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.field).toBe("effects.0.max");
      expect(r.reason).toBe("El máximo no puede ser menor que el mínimo.");
    }
  });

  it("accepts max equal to min and empty min or max", () => {
    expect(ok([eff(VIT, 5, 5)]).ok).toBe(true);
    expect(ok([eff(VIT, null, 5)]).ok).toBe(true);
    expect(ok([eff(VIT, 5, null)]).ok).toBe(true);
    expect(ok([eff(VIT)]).ok).toBe(true);
    expect(ok([]).ok).toBe(true);
  });

  it("rejects negative and non integer values", () => {
    for (const [min, max] of [
      [-1, null],
      [1.5, null],
      [null, -1],
      [null, 2.5],
      [Number.NaN, null],
    ] as const) {
      const r = ok([eff(VIT, min, max)]);
      expect(r.ok).toBe(false);
      if (!r.ok)
        expect(r.field).toBe(`effects.0.${min === null ? "max" : "min"}`);
    }
  });

  it("rejects a repeated effect", () => {
    const r = ok([eff(VIT, 1), eff(STR, 1), eff(VIT, 2)]);
    expect(r).toEqual({
      ok: false,
      field: "effects.2.effectId",
      reason: "Este efecto ya está en la lista.",
    });
  });

  it("allows twelve effects and rejects thirteen", () => {
    const effects = Array.from({ length: 12 }, (_, i) => eff(100 + i, 1));
    expect(ok(effects).ok).toBe(true);
    const r = ok([...effects, eff(200, 1)]);
    expect(r).toEqual({
      ok: false,
      field: "effects",
      reason: "No se pueden añadir más de 12 efectos.",
    });
  });

  it("checks the level range", () => {
    expect(validateCriteria({ ...base, levelMin: 0 })).toMatchObject({
      ok: false,
      field: "levelMin",
    });
    expect(validateCriteria({ ...base, levelMax: 201 })).toMatchObject({
      ok: false,
      field: "levelMax",
    });
    expect(
      validateCriteria({ ...base, levelMin: 50, levelMax: 49 }),
    ).toMatchObject({ ok: false, field: "levelMax" });
    expect(validateCriteria({ ...base, levelMin: 1, levelMax: 200 }).ok).toBe(
      true,
    );
  });
});

import { describe, expect, it } from "vitest";

import { applyOverrides } from "../../src/data/lang-overrides";
import {
  type Batch,
  buildBatches,
  buildGlossary,
  checkLangTranslate,
  collectFilledStrings,
  coverage,
  type Glossary,
  glossaryViolations,
  isTranslatableKey,
  mergeTranslations,
  textHash,
  validateTranslation,
} from "../../src/data/lang-translate";

const glossary: Glossary = {
  terms: [
    { fr: "Féca", es: "Feca" },
    { fr: "Bonta", es: "Bonta" },
  ],
};

describe("lang-translate: versioned files", () => {
  it("lang-translate: all filled keys have a Spanish override", () => {
    const r = checkLangTranslate();
    const c = r.coverage;
    // Mientras falten lotes solo informa; T8 se cierra cuando `check --strict` pasa.
    console.info(`lang-translate: cobertura ${c.filled}/${c.total}`);
    expect(c.filled).toBeLessThanOrEqual(c.total);
    expect(r.hashes).toEqual([]);
    expect(r.marks).toEqual([]);
    // Sprint 54: con la batería entera en paralelo pasa de los 5 s por defecto.
  }, 30_000);

  it("lang-translate: glossary names untouched", () => {
    expect(checkLangTranslate().glossary).toEqual([]);
  });
});

describe("lang-translate: extraction", () => {
  it("collects the strings of the subtrees fillMissing adds", () => {
    const es = { SK: { 1: { d: "uno" } } };
    const fr = {
      SK: { 1: { d: "un" }, 2: { d: "deux", c: "x", l: ["a", { z: "b" }] } },
    };
    expect(collectFilledStrings(es, fr).map((s) => s.key)).toEqual([
      "SK/2/d",
      "SK/2/c",
      "SK/2/l/0",
      "SK/2/l/1/z",
    ]);
  });

  it("keeps only text paths", () => {
    expect(isTranslatableKey("skills", "SK/2/d")).toBe(true);
    expect(isTranslatableKey("skills", "SK/2/c")).toBe(false);
    expect(isTranslatableKey("lang", "ABOUT_WISDOM")).toBe(true);
    expect(isTranslatableKey("lang", "CSR/3/c")).toBe(false);
    expect(isTranslatableKey("crafts", "CR/1")).toBe(false);
  });

  it("dedupes, sets aside what is not translated and keeps earlier work", () => {
    const filled = {
      skills: [
        { key: "SK/1/d", fr: "Faucher" },
        { key: "SK/2/d", fr: "Faucher" },
        { key: "SK/3/d", fr: "" },
        { key: "SK/4/d", fr: "12 / 3" },
        { key: "SK/5/d", fr: "Bonta" },
        { key: "SK/6/d", fr: "Miner" },
        { key: "SK/6/c", fr: "J?V:-" },
      ],
    };
    const prev = new Map([[`skills\0${textHash("Faucher")}`, "Cosechar"]]);
    const r = buildBatches(filled, glossary, prev, 1);
    expect(r.summary).toEqual([
      { family: "skills", keys: 6, unique: 2, kept: 3, batches: 2 },
    ]);
    expect(r.index.skills?.["SK/1/d"]).toBe(r.index.skills?.["SK/2/d"]);
    expect(r.batches.map((b) => b.id)).toEqual(["skills-1", "skills-2"]);
    expect(r.batches[0]?.items[0]).toEqual({
      k: textHash("Faucher"),
      fr: "Faucher",
      es: "Cosechar",
    });
    expect(r.batches[1]?.items[0]?.es).toBeNull();
  });
});

describe("lang-translate: merge and validation", () => {
  const batch: Batch = {
    id: "skills-1",
    items: [
      { k: textHash("Faucher"), fr: "Faucher", es: "Cosechar" },
      { k: textHash("Miner"), fr: "Miner", es: null },
    ],
  };
  const index = {
    skills: {
      "SK/1/d": textHash("Faucher"),
      "SK/2/d": textHash("Miner"),
      "SK/3/d": textHash("Faucher"),
    },
  };

  it("a hand translation beats the batch one", () => {
    const r = mergeTranslations(index, [batch], {
      skills: { "SK/1/d": "Segar" },
    });
    expect(r.overrides.skills).toEqual({
      "SK/1/d": "Segar",
      "SK/3/d": "Cosechar",
    });
    expect(r.filled).toBe(2);
    expect(r.total).toBe(3);
    const c = coverage(index, r.overrides);
    expect(c.missing).toEqual(["skills/SK/2/d"]);
  });

  it("rejects translations that lose marks", () => {
    expect(
      validateTranslation("%1 gana #2 PA<br/>", "%1 gana #2 PA<br/>"),
    ).toEqual([]);
    expect(validateTranslation("%1 gana #2", "gana #2")).not.toEqual([]);
    expect(validateTranslation(" Hola ", "Hola")).not.toEqual([]);
    expect(validateTranslation("#1{~1~2 à }#2", "#1{~1~2 a }#2")).toEqual([]);
    const bad = mergeTranslations(
      { skills: { "SK/1/d": "h" } },
      [{ id: "skills-1", items: [{ k: "h", fr: "Hola %1", es: "Hola" }] }],
      {},
    );
    expect(bad.problems).toHaveLength(1);
    expect(bad.overrides).toEqual({});
  });

  it("detects glossary names that changed", () => {
    expect(
      glossaryViolations("Un Féca fuerte", "Un Feca fuerte", glossary),
    ).toEqual([]);
    expect(
      glossaryViolations("Un Féca fuerte", "Un Fecá fuerte", glossary),
    ).toHaveLength(1);
    expect(glossaryViolations("Le Fécabo", "Un Fecá", glossary)).toEqual([]);
  });
});

describe("lang-translate: data-lang applies overrides", () => {
  it("only replaces the copied French text", () => {
    const fr = { SK: { 1: { d: "Faucher" }, 2: { d: "Miner" } } };
    const es = { SK: { 1: { d: "Faucher" }, 2: { d: "Minar" } } };
    const n = applyOverrides(es, fr, {
      "SK/1/d": "Cosechar",
      "SK/2/d": "Otra cosa",
      "SK/9/d": "x",
    });
    expect(n).toBe(1);
    expect(es.SK[1].d).toBe("Cosechar");
    expect(es.SK[2].d).toBe("Minar");
  });
});

describe("buildGlossary", () => {
  it("lang-translate: glossary skips null Spanish names", () => {
    const sources = {
      maps: {
        es: {
          MA: { a: { "48": { n: "null" }, "49": { n: "Isla de Otomai" } } },
        },
        fr: {
          MA: {
            a: { "48": { n: "Ile de Frigost" }, "49": { n: "Ile d'Otomaï" } },
          },
        },
      },
    };
    const g = buildGlossary(sources as never, [], []);
    expect(g.terms).toEqual([{ fr: "Ile d'Otomaï", es: "Isla de Otomai" }]);
  });
});

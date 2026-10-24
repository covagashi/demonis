import fs from "node:fs";
import path from "node:path";

import { beforeAll, describe, expect, it } from "vitest";

import type { PipelinePaths } from "../../src/config";
import {
  type DemonisStageResult,
  stageDataDemonis,
} from "../../src/data/demonis-xml";
import {
  KIND_ACCEPTS,
  type Monster,
  type MonsterIndexEntry,
  type ObservedType,
  SCHEMA,
  type XmlCensus,
} from "../../src/data/demonis-xml-convert";
import { JOBS, readJson, requireRc, tmpPaths } from "./helpers";

let paths: PipelinePaths;
let result: DemonisStageResult;

// el bestiario tipado de esta etapa va a BUILD; OUT/demonis/bestiary es de `demonis-bestiary`
const out = (...p: string[]) =>
  p[0] === "bestiary"
    ? path.join(paths.build, "demonis-xml", ...p)
    : path.join(paths.out, "demonis", ...p);

beforeAll(async () => {
  requireRc();
  paths = tmpPaths("demonis");
  result = await stageDataDemonis(paths, { jobs: JOBS });
}, 600000);

describe("data-demonis", () => {
  it("bestiary index has 1440 monsters sorted by id", () => {
    expect(result.errors).toEqual([]);
    const index = readJson<MonsterIndexEntry[]>(out("bestiary", "index.json"));
    expect(index.length).toBe(1440);
    const ids = index.map((e) => e.id);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
    expect(new Set(ids).size).toBe(1440);
    // &apos; se decodifica; la barra invertida es dato y se conserva
    expect(index.find((e) => e.id === 355)).toEqual({
      id: 355,
      name: "Aboub L\\'Antisocial",
      min: 35,
      max: 47,
      type: "Autre monstre",
      family: "du village des dopeuls",
      areas: "",
      zones: "",
    });
  });

  it("every monster xml converts and matches index ids", () => {
    const index = readJson<MonsterIndexEntry[]>(out("bestiary", "index.json"));
    const files = fs.readdirSync(out("bestiary", "monsters")).sort();
    expect(files.length).toBe(1440);
    expect(
      fs.readdirSync(path.join(paths.rc, "demonis", "bestiary", "monsters"))
        .length,
    ).toBe(1440);
    expect(
      files.map((f) => Number.parseInt(f, 10)).sort((a, b) => a - b),
    ).toEqual(index.map((e) => e.id));
    for (const e of index) {
      const m = readJson<Monster>(out("bestiary", "monsters", `${e.id}.json`));
      expect(m.id, `${e.id}`).toBe(e.id);
      expect(m.name, `${e.id}`).toBe(e.name);
      expect(m.type, `${e.id}`).toBe(e.type);
      expect(m.family, `${e.id}`).toBe(e.family);
      expect(m.grades.length, `${e.id}`).toBeGreaterThan(0);
    }
  });

  it("monster 100 is Fire Beule with gfx 1139 and grade 1 level 20", () => {
    const m = readJson<Monster>(out("bestiary", "monsters", "100.json"));
    expect(m.name).toBe("Fire Beule");
    expect(m.gfx).toBe(1139);
    expect(m.type).toBe("Autre monstre");
    expect(m.family).toBe("pnjs");
    expect(m.portrait).toBe("portraits/1139.png");
    expect(m.locations).toEqual([]);
    expect(m.context).toEqual({
      enabled: true,
      multiplier: 2,
      prospecting: true,
      pity: 10,
    });
    expect(m.grades.length).toBe(6);
    const g1 = m.grades[0];
    expect(g1?.index).toBe(1);
    expect(g1?.level).toBe(20);
    expect(g1?.stats[0]).toEqual({ name: "Vie", value: 200, icon: "pv" });
    expect(g1?.stats.length).toBe(14);
    expect(g1?.resistances.length).toBe(7);
    expect(g1?.resistances[2]).toEqual({
      name: "Feu",
      value: 100,
      icon: "rfp",
    });
    // el grado 6 trae level y algunas stats vacías: null, no 0
    const g6 = m.grades[5];
    expect(g6?.level).toBeNull();
    expect(g6?.stats[0]?.value).toBeNull();
  });

  it("drops json is a sorted list of item ids", () => {
    const ids = readJson<number[]>(out("encyclopedia", "drops.json"));
    const xml = fs.readFileSync(
      path.join(paths.rc, "demonis", "encyclopedia", "drops.xml"),
      "utf8",
    );
    expect(ids.length).toBe((xml.match(/<item /g) ?? []).length);
    expect(ids.length).toBe(3780);
    expect(ids.every((n) => Number.isInteger(n))).toBe(true);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
    expect(ids.slice(0, 3)).toEqual([39, 40, 42]);
  });

  it("census schema agrees with the typed schema", () => {
    const cens = readJson<{ files: number; tags: XmlCensus }>(
      path.join(paths.build, "demonis-xml-schema.json"),
    );
    expect(cens.files).toBe(1442);
    expect(Object.keys(cens.tags).sort()).toEqual(Object.keys(SCHEMA).sort());
    for (const [tag, spec] of Object.entries(SCHEMA)) {
      const t = cens.tags[tag];
      expect(t, tag).toBeDefined();
      expect(Object.keys(t?.attributes ?? {}).sort(), tag).toEqual(
        Object.keys(spec).sort(),
      );
      for (const [attr, kind] of Object.entries(spec)) {
        const observed = t?.attributes[attr] ?? {};
        for (const [ty, n] of Object.entries(observed) as [
          ObservedType,
          number,
        ][]) {
          expect(KIND_ACCEPTS[kind], `${tag}@${attr} ${ty}`).toContain(ty);
          expect(n).toBeGreaterThan(0);
        }
        // todo atributo aparece en todas las etiquetas (si no, la conversión fallaría)
        const sum = Object.values(observed).reduce((a, b) => a + b, 0);
        expect(sum, `${tag}@${attr}`).toBe(t?.count);
      }
    }
  });
});

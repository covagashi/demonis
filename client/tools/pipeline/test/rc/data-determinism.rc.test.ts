import path from "node:path";

import { describe, expect, it } from "vitest";

import { stageDataLang } from "../../src/data/lang";
import { stageDataMaps } from "../../src/data/maps";
import { hashTree, JOBS_HIGH, requireRc, tmpPaths } from "./helpers";

/** lang/es completo y los 500 primeros mapas, con caché vacía y `jobs` workers. */
async function build(tag: string, jobs: number) {
  const p = tmpPaths(tag);
  const lang = await stageDataLang(p, { jobs, langs: "es" });
  const maps = await stageDataMaps(p, { jobs, limit: 500 });
  expect(lang.errors).toEqual([]);
  expect(maps.errors).toEqual([]);
  expect(maps.files).toBe(500);
  return {
    lang: hashTree(path.join(p.out, "lang", "es")),
    maps: hashTree(path.join(p.out, "maps")),
  };
}

describe("data-determinism", () => {
  it("data outputs are byte-identical with jobs 1 and jobs 8", async () => {
    requireRc();
    const one = await build("det-j1", 1);
    const many = await build("det-jn", JOBS_HIGH);
    expect(many.lang).toBe(one.lang);
    expect(many.maps).toBe(one.maps);
  }, 3600000);
});

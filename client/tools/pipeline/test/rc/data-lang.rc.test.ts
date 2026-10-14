import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";

import { beforeAll, describe, expect, it } from "vitest";

import type { PipelinePaths } from "../../src/config";
import {
  type LangManifest,
  type LangStageResult,
  stageDataLang,
} from "../../src/data/lang";
import { sha1File } from "../../src/util/hash";
import { JOBS, readJson, requireRc, runPython, tmpPaths } from "./helpers";

let paths: PipelinePaths;
let result: LangStageResult;

const langOut = (lang: string, f: string) =>
  path.join(paths.out, "lang", lang, f);
const family = <T>(lang: string, fam: string) =>
  readJson<T>(langOut(lang, `${fam}.json`));
const keys = (o: unknown): number => Object.keys(o as object).length;

beforeAll(async () => {
  requireRc();
  paths = tmpPaths("lang");
  result = await stageDataLang(paths, { jobs: JOBS });
}, 600000);

describe("data-lang", () => {
  it("lang es has 38 families and versions match txt", async () => {
    expect(result.errors).toEqual([]);
    const txt = fs
      .readFileSync(
        path.join(paths.rc, "data", "lang", "versions_es.txt"),
        "utf8",
      )
      .trim();
    expect(txt.startsWith("&f=")).toBe(true);
    const entries = txt
      .slice(3)
      .split("|")
      .filter(Boolean)
      .map((e) => e.split(","));
    expect(entries.length).toBe(38);
    const m = readJson<LangManifest>(langOut("es", "manifest.json"));
    expect(m.lang).toBe("es");
    expect(m.generatedFrom).toBe("versions_es.txt");
    expect(Object.keys(m.families).length).toBe(38);
    for (const [fam, , ver] of entries) {
      const f = m.families[fam as string];
      expect(f?.version, fam).toBe(Number(ver));
      expect(f?.sourceSwf, fam).toBe(`${fam}_es_${ver}.swf`);
      const swf = path.join(
        paths.rc,
        "data",
        "lang",
        "swf",
        f?.sourceSwf ?? "",
      );
      expect(await sha1File(swf), fam).toBe(f?.sourceSha1);
      const json = langOut("es", `${fam}.json`);
      expect(await sha1File(json), fam).toBe(f?.jsonSha1);
      expect(fs.statSync(json).size, fam).toBe(f?.bytes);
    }
  });

  it("lang es record counts match research", () => {
    const items = family<{ I: { u: object; t: object } }>("es", "items");
    expect([keys(items.I.u), keys(items.I.t)]).toEqual([11932, 123]);
    expect(keys(family<{ ISTA: object }>("es", "itemstats").ISTA)).toBe(8926);
    expect(keys(family<{ IS: object }>("es", "itemsets").IS)).toBe(220);
    expect(keys(family<{ CR: object }>("es", "crafts").CR)).toBe(2411);
    expect(keys(family<{ S: object }>("es", "spells").S)).toBe(2388);
    expect(keys(family<{ E: object }>("es", "effects").E)).toBe(594);
    expect(keys(family<{ M: object }>("es", "monsters").M)).toBe(1563);
    const npc = family<{ N: { d: object; a: object } }>("es", "npc");
    expect([keys(npc.N.d), keys(npc.N.a)]).toEqual([1216, 10]);
    const dialog = family<{ D: { q: object; a: object } }>("es", "dialog");
    expect([keys(dialog.D.q), keys(dialog.D.a)]).toEqual([5568, 6306]);
    const maps = family<{ MA: { m: object; sa: object; a: object } }>(
      "es",
      "maps",
    );
    expect([keys(maps.MA.m), keys(maps.MA.sa), keys(maps.MA.a)]).toEqual([
      10563, 411, 48,
    ]);
    const io = family<{ IO: { g: object; d: object } }>(
      "es",
      "interactiveobjects",
    );
    expect([keys(io.IO.g), keys(io.IO.d)]).toEqual([196, 111]);
    expect(keys(family<{ SK: object }>("es", "skills").SK)).toBe(152);
    expect(keys(family<{ J: object }>("es", "jobs").J)).toBe(39);
    expect(keys(family<{ H: { h: object } }>("es", "houses").H.h)).toBe(1056);
    const quests = family<{ Q: { q: object; s: object; o: object } }>(
      "es",
      "quests",
    );
    expect([keys(quests.Q.q), keys(quests.Q.s), keys(quests.Q.o)]).toEqual([
      604, 1035, 4742,
    ]);
    expect(keys(family<{ G: object }>("es", "classes").G)).toBe(12);
    // El sprint dice AUA=21, pero la referencia (langall_es.txt: "AUA = {<20 ids 12..6>")
    // y los datos dan 20.
    const audio = family<{ AUE: object; AUM: object; AUA: object }>(
      "es",
      "audio",
    );
    expect([keys(audio.AUE), keys(audio.AUM), keys(audio.AUA)]).toEqual([
      766, 42, 20,
    ]);
    // 2.785 variables sueltas sin contar VERSION (que toda familia define)
    const lang = family<Record<string, unknown>>("es", "lang");
    expect("VERSION" in lang).toBe(true);
    expect(keys(lang) - 1).toBe(2785);
  });

  it("lang es json equals python reference", () => {
    const ref = fs.mkdtempSync(path.join(os.tmpdir(), "dc-pylang-"));
    runPython("langdump.py", [path.join(paths.rc, "data", "lang"), "es", ref]);
    const files = fs.readdirSync(ref).sort();
    expect(files.length).toBe(38);
    const different: string[] = [];
    for (const f of files) {
      const py = readJson<unknown>(path.join(ref, f));
      const ts = readJson<unknown>(langOut("es", f));
      if (!isDeepStrictEqual(py, ts)) different.push(f);
    }
    expect(different).toEqual([]);
  });

  it("lang es string literals are utf-8 (no mojibake)", () => {
    for (const f of readManifestFamilies("es")) {
      const text = fs.readFileSync(langOut("es", `${f}.json`), "utf8");
      expect(text.includes("Â°"), f).toBe(false);
      expect(text.includes("Â«"), f).toBe(false);
      expect(text.includes("�"), f).toBe(false);
    }
    const dialog = fs.readFileSync(langOut("es", "dialog.json"), "utf8");
    expect(dialog).toContain("N°");
  });

  it("lang es total size is about 10.2 MB", () => {
    // 10.168 KiB de JSON (TOTAL json KB de langall_es.txt, que el sprint llama 10,2 MB)
    const expected = 10168 * 1024;
    const m = readJson<LangManifest>(langOut("es", "manifest.json"));
    const total = Object.values(m.families).reduce((a, f) => a + f.bytes, 0);
    expect(total).toBeGreaterThan(expected * 0.98);
    expect(total).toBeLessThan(expected * 1.02);
  });

  it("lang fr has 38 families", () => {
    const m = readJson<LangManifest>(langOut("fr", "manifest.json"));
    expect(Object.keys(m.families).length).toBe(38);
    expect(result.counts.fr).toBe(38);
    expect(result.counts.es).toBe(38);
    expect(fs.readdirSync(path.join(paths.out, "lang", "fr")).length).toBe(39);
  });

  it("lang coverage lists no family missing in es", () => {
    const cov = readJson<
      Record<string, { missing: string[]; fromFr: string[] }>
    >(path.join(paths.build, "lang-coverage.json"));
    expect(cov.es).toEqual({ missing: [], fromFr: [] });
    expect(Object.keys(cov)).not.toContain("fr");
  });
});

function readManifestFamilies(lang: string): string[] {
  return Object.keys(
    readJson<LangManifest>(langOut(lang, "manifest.json")).families,
  ).sort();
}

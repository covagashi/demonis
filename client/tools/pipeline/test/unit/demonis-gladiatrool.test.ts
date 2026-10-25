import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import type { PipelinePaths } from "../../src/config";
import {
  GLADIA_CATALOGS,
  stageDemonisGladiatrool,
  validateGladiaCatalog,
} from "../../src/data/demonis-gladiatrool";

const ENEMIES = { "4102": { n: "Boufmouth légendaire", g: 2525 } };
const SPELLS = {
  "30000": { n: "Bénédiction", d: "", i: { up: 221 }, l1: [[]] },
};
const REWARDS = {
  items: { "30400": { n: "Galea Troolex" } },
  rides: { "92": {} },
};
const TONICS = {
  schema: 1,
  definitions: [
    { source: 16269, name: "Tonique Lucrum", kind: "STAT", grade: "SIMPLE" },
  ],
};
const WEAPONS = { schema: 1, weapons: [{ source: 12782, name: "Bâton" }] };

describe("demonis-gladiatrool validation", () => {
  it("accepts well-formed sample catalogs", () => {
    expect(validateGladiaCatalog("enemies", ENEMIES)).toEqual([]);
    expect(validateGladiaCatalog("spells", SPELLS)).toEqual([]);
    expect(validateGladiaCatalog("rewards", REWARDS)).toEqual([]);
    expect(validateGladiaCatalog("tonics", TONICS)).toEqual([]);
    expect(validateGladiaCatalog("weapons", WEAPONS)).toEqual([]);
  });

  it("rejects non numeric keys, missing schema and bad entries", () => {
    expect(validateGladiaCatalog("enemies", { foo: { n: "x" } })).toHaveLength(
      1,
    );
    expect(validateGladiaCatalog("enemies", {})).toEqual(["enemies: vacío"]);
    expect(validateGladiaCatalog("spells", { "30000": { n: "x" } })).toEqual([
      "spells[30000]: sin icono `i`",
    ]);
    expect(validateGladiaCatalog("rewards", { items: {} })).not.toEqual([]);
    expect(validateGladiaCatalog("tonics", { ...TONICS, schema: 2 })).toEqual([
      "tonics: schema distinto de 1",
    ]);
    expect(
      validateGladiaCatalog("tonics", {
        schema: 1,
        definitions: [{ source: 1, name: "x", kind: "OTHER", grade: "SIMPLE" }],
      }),
    ).toEqual(["tonics.definitions[0]: kind inválido"]);
    expect(
      validateGladiaCatalog("weapons", { schema: 1, weapons: [] }),
    ).not.toEqual([]);
  });
});

describe("stageDemonisGladiatrool", () => {
  const write = (dir: string, name: string, data: unknown): void =>
    fs.writeFileSync(path.join(dir, name), JSON.stringify(data, null, 2));

  it("copies the five catalogs with stable JSON and reports errors", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gladia-"));
    const src = path.join(tmp, "src");
    fs.mkdirSync(src);
    const samples: Record<string, unknown> = {
      "client-enemies.json": ENEMIES,
      "client-spells.json": SPELLS,
      "client-rewards.json": REWARDS,
      "tonics.json": TONICS,
      "weapons.json": WEAPONS,
    };
    for (const [name, data] of Object.entries(samples)) write(src, name, data);
    const paths = { out: path.join(tmp, "out") } as PipelinePaths;

    const ok = await stageDemonisGladiatrool(paths, src);
    expect(ok).toMatchObject({ code: 0, catalogs: 5, errors: [] });
    for (const { dst } of GLADIA_CATALOGS) {
      const file = path.join(tmp, "out", "demonis", "gladiatrool", dst);
      expect(fs.readFileSync(file, "utf8").endsWith("\n")).toBe(true);
    }

    write(src, "weapons.json", { schema: 2, weapons: [] });
    fs.rmSync(path.join(src, "tonics.json"));
    const bad = await stageDemonisGladiatrool(paths, src);
    expect(bad.code).toBe(1);
    expect(bad.catalogs).toBe(0);
    expect(bad.errors).toHaveLength(2);
    fs.rmSync(tmp, { recursive: true, force: true });
  });
});

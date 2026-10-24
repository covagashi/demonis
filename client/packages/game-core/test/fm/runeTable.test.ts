import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import {
  FM_RUNES,
  FM_SIGNATURE_TEMPLATE,
  runesForEffect,
  runeTier,
} from "../../src/fm/runeTable";

const HERE = dirname(fileURLToPath(import.meta.url));
const CLIENT = resolve(HERE, "../../../..");
const TABLE = resolve(CLIENT, "packages/game-core/src/fm/runeTable.ts");
const GEN = resolve(CLIENT, "tools/bot/scripts/gen-fm-runes.ts");
/** El volcado vive fuera del repo: ruta por entorno o `../Demonis/...` desde `client/`. */
const DUMP =
  process.env.FM_SQL ??
  resolve(CLIENT, "../Demonis/00-kit/db-1.43.7/demonis_game.sql");

describe("gen-fm-runes", () => {
  it("gen-fm-runes: 53 runes and same output twice", () => {
    expect(FM_RUNES).toHaveLength(53);
    const ids = FM_RUNES.map((r) => r.template);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
    expect(new Set(ids).size).toBe(53);
    expect(FM_RUNES.every((r) => r.template !== FM_SIGNATURE_TEMPLATE)).toBe(
      true,
    );
    if (!existsSync(DUMP)) return; // sin volcado: solo se comprueba el fichero generado
    const cache = resolve(CLIENT, "node_modules/.cache");
    mkdirSync(cache, { recursive: true });
    const run = (out: string) =>
      spawnSync("pnpm", ["exec", "tsx", GEN, "--sql", DUMP, "--out", out], {
        cwd: CLIENT,
        encoding: "utf8",
      });
    const tmpA = resolve(cache, "fm-runes-a.ts");
    const tmpB = resolve(cache, "fm-runes-b.ts");
    expect(run(tmpA).status).toBe(0);
    expect(run(tmpB).status).toBe(0);
    const a = readFileSync(tmpA, "utf8");
    expect(a).toBe(readFileSync(tmpB, "utf8"));
    expect(a).toBe(readFileSync(TABLE, "utf8"));
  }, 120_000);
});

describe("runeTable", () => {
  it("runeTier: Fo Pa Fo Ra Fo are 0 1 2", () => {
    expect([1519, 1545, 1551].map(runeTier)).toEqual([0, 1, 2]);
  });

  it("runeTier: Vi tiers by bonus 3 10 30", () => {
    expect([1523, 1548, 1554].map(runeTier)).toEqual([0, 1, 2]);
    const bonus = [1523, 1548, 1554].map(
      (t) => FM_RUNES.find((r) => r.template === t)?.bonus,
    );
    expect(bonus).toEqual([3, 10, 30]);
  });

  it("runeTier: Pod tiers by bonus 10 30 100", () => {
    expect([7443, 7444, 7445].map(runeTier)).toEqual([0, 1, 2]);
  });

  it("runeTier: unknown template is null", () => {
    expect(runeTier(7508)).toBeNull();
    expect(runeTier(1)).toBeNull();
  });

  it("runesForEffect: Ga Pa alone in tier 0", () => {
    const list = runesForEffect(111).filter((r) => r.template === 1557);
    expect(list).toHaveLength(1);
    expect(list[0]?.tier).toBe(0);
    expect(runesForEffect(128).map((r) => [r.template, r.tier])).toEqual([
      [1558, 0],
    ]);
  });

  it("runesForEffect: strength runes sorted by tier", () => {
    expect(runesForEffect(118).map((r) => r.template)).toEqual([
      1519, 1545, 1551,
    ]);
  });

  it("runesForEffect: Pi uses effect 225 with two tiers", () => {
    expect(runesForEffect(225).map((r) => r.template)).toEqual([7446, 10613]);
  });

  it("runesForEffect: effect without runes is empty", () => {
    expect(runesForEffect(99999)).toEqual([]);
  });

  it("FM_RUNES: spec examples carry effect and bonus", () => {
    const by = (t: number) => FM_RUNES.find((r) => r.template === t);
    expect(by(1519)).toMatchObject({ effect: 118, bonus: 1 });
    expect(by(1545)).toMatchObject({ effect: 118, bonus: 3 });
    expect(by(1551)).toMatchObject({ effect: 118, bonus: 10 });
    expect(by(1558)).toMatchObject({ effect: 128, bonus: 1 });
    expect(by(7446)?.effect).toBe(225);
    expect(by(10613)?.effect).toBe(225);
  });

  it("FM_RUNES: every tier is unique within an effect", () => {
    const seen = new Set<string>();
    for (const r of FM_RUNES) {
      const key = `${r.effect}:${r.tier}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  it("FM_SIGNATURE_TEMPLATE is 7508", () => {
    expect(FM_SIGNATURE_TEMPLATE).toBe(7508);
  });
});

import fs from "node:fs";

import { beforeAll, describe, expect, it } from "vitest";

import { type CensusOutput, stageCensus } from "../../src/census/census";
import { classifyPath } from "../../src/census/rules";
import type { Census } from "../../src/census/types";
import { resolvePaths } from "../../src/config";

const paths = resolvePaths({});

let out: CensusOutput;
let census: Census;

beforeAll(async () => {
  if (!fs.existsSync(paths.rc)) {
    throw new Error(`RC no encontrado: ${paths.rc}; define DC_RC`);
  }
  out = await stageCensus(paths, { jobs: 3 });
  census = out.census;
}, 600000);

describe("census", () => {
  it("census: every swf has a category", () => {
    expect(census.files.length).toBe(26416);
    const noCat = census.files.filter((f) => !classifyPath(f.path));
    const errors = census.files.filter((f) => f.error !== undefined);
    expect(noCat.map((f) => f.path)).toEqual([]);
    expect(errors.map((f) => `${f.path}: ${f.error}`)).toEqual([]);
  });

  it("census: category totals match inventory", () => {
    const expected: Record<string, number> = {
      sprite: 1236,
      rider: 86,
      accessory: 12,
      ground: 2,
      background: 923,
      object: 12,
      spell: 489,
      spellIcon: 678,
      item: 6899,
      artwork: 1350,
      cinematic: 40,
      map: 12744,
      lang: 299,
      sound: 2,
      doc: 827,
      tutorial: 114,
      demonis: 238,
      rsl: 2,
      ui: 460,
      other: 3,
    };
    for (const [cat, n] of Object.entries(expected)) {
      expect(census.totals[cat as keyof Census["totals"]], cat).toBe(n);
    }
  });

  it("census: gfx symbol classes match research", () => {
    const g = new Map<string, number>();
    const o = new Map<string, number>();
    const gIds = new Set<string>();
    const oIds = new Set<string>();
    const bump = (m: Map<string, number>, k: string) =>
      m.set(k, (m.get(k) ?? 0) + 1);
    for (const f of census.files) {
      if (!f.symbols) continue;
      const isG = /^clips\/gfx\/g\d/.test(f.path);
      const m = isG ? g : o;
      const ids = isG ? gIds : oIds;
      for (const [id, s] of Object.entries(f.symbols)) {
        bump(m, s.cls);
        ids.add(id);
      }
    }
    expect(Object.fromEntries(g)).toEqual({
      static: 695,
      random_variant: 93,
      random_child: 43,
      stop_multi: 4,
    });
    expect(gIds.size).toBe(835);
    expect(Object.fromEntries(o)).toEqual({
      static: 5378,
      random_variant: 328,
      random_child: 429,
      stop_multi: 102,
      anim_loop: 15,
      anim_child: 80,
      procedural: 7,
    });
    expect(oIds.size).toBe(6310);
    expect(census.duplicates.length).toBe(27);
    for (const d of census.duplicates) {
      expect(d.files.length).toBe(d.sha1.length);
      expect(d.chosen).not.toBe("");
    }
  });

  it("census: spell classes match research", () => {
    const counts = new Map<string, number>();
    const patterns = new Set<string>();
    for (const f of census.files) {
      if (f.category !== "spell" || !f.spell) continue;
      counts.set(f.spell.cls, (counts.get(f.spell.cls) ?? 0) + 1);
      if (f.spell.pattern) patterns.add(f.spell.pattern);
    }
    expect(Object.fromEntries(counts)).toEqual({
      timeline: 309,
      procedural: 145,
      parametric: 33,
      noAs: 2,
    });
    expect(patterns.size).toBe(128);
  });

  it("census: sprite flags match research", () => {
    const root = census.files.filter((f) =>
      /^clips\/sprites\/[^/]+\.swf$/.test(f.path),
    );
    expect(root.length).toBe(1231);
    const styles = new Map<string, number>();
    let usesColor = 0;
    let usesAccessory = 0;
    let mountLayers = 0;
    for (const f of root) {
      expect(f.sprite, f.path).toBeDefined();
      if (!f.sprite) continue;
      styles.set(
        f.sprite.exportStyle,
        (styles.get(f.sprite.exportStyle) ?? 0) + 1,
      );
      if (f.sprite.usesColor) usesColor++;
      if (f.sprite.usesAccessory) usesAccessory++;
      if (f.sprite.hasMountLayers) mountLayers++;
    }
    expect(Object.fromEntries(styles)).toEqual({
      retro: 1126,
      legacy: 80,
      none: 16,
      other: 9,
    });
    expect(usesColor).toBe(406);
    expect(usesAccessory).toBe(193);
    expect(mountLayers).toBe(14);
  });

  it("census: exclusions have reasons", () => {
    let excluded = 0;
    for (const f of census.files) {
      if (!f.excluded) continue;
      excluded++;
      expect(f.excluded.reason.length).toBeGreaterThan(0);
      expect(f.excluded.sprint.length).toBeGreaterThan(0);
    }
    expect(excluded).toBeGreaterThan(0);
    // los 16 sprites de la raíz sin exports están excluidos
    const emptySprites = census.files.filter(
      (f) => /^clips\/sprites\/[^/]+\.swf$/.test(f.path) && f.exports === 0,
    );
    expect(emptySprites.length).toBe(16);
    for (const f of emptySprites) {
      expect(f.excluded, f.path).toBeDefined();
    }
  });
});

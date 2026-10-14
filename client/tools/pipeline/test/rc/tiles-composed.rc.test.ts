import fs from "node:fs";
import path from "node:path";

import { beforeAll, describe, expect, it } from "vitest";

import type { Census } from "../../src/census/types";
import {
  COMPOSED_DIR,
  type ComposedCandidate,
  compareComposed,
  composedCandidates,
  composedKnownKey,
  parityTicks,
  readComposedIndex,
  TileFrames,
} from "../../src/shapes/tiles-composed";
import { readSpriteMeta, readSpriteMetaFile } from "../../src/sprites/packed";
import {
  loadSpriteKnownIssues,
  MISMATCH_THRESHOLD,
} from "../../src/sprites/review";
import { validateSpriteMeta } from "../../src/sprites/schema";
import { ROOT_ANIM } from "../../src/sprites/types";
import { base, readJson } from "./helpers";

// lee la salida de `pnpm pipeline tiles-composed` (sprint 13 T9)
let frames: TileFrames;
let candidates: ComposedCandidate[];
let index: number[];

const pageBytes = (dir: string): number => {
  let n = 0;
  for (const f of fs.readdirSync(dir)) {
    if (!/^atlas-\d+\.json$/.test(f)) continue;
    const sheet = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as {
      meta: { size: { w: number; h: number } };
    };
    n += sheet.meta.size.w * sheet.meta.size.h * 4;
  }
  return n;
};

beforeAll(() => {
  frames = new TileFrames(base.out);
  candidates = composedCandidates(
    base,
    readJson<Census>(path.join(base.build, "census.json")),
    frames,
  );
  index = readComposedIndex(base) ?? [];
});

describe("tiles-composed", () => {
  it("candidates are the 18 animated objects over 16 MiB", () => {
    expect(candidates.map((c) => c.id)).toEqual([
      85, 242, 244, 245, 325, 591, 1542, 1937, 1938, 1939, 1940, 1941, 1942,
      1943, 1944, 1963, 2319, 4810,
    ]);
  });

  it("242 atlas under 5 % of its baked frames", () => {
    const c = candidates.find((x) => x.id === 242) as ComposedCandidate;
    expect(c.frames).toBe(969);
    const dir = path.join(base.out, COMPOSED_DIR, "242");
    const pages = pageBytes(dir);
    expect(pages).toBeGreaterThan(0);
    expect(pages).toBeLessThan(0.05 * c.bakedBytes);
    // el meta publicado es un SpriteMeta schema 2 de `kind "object"` con una sola animación `_root`
    const file = readSpriteMetaFile(dir);
    expect(validateSpriteMeta(file).ok).toBe(true);
    const meta = readSpriteMeta(dir);
    expect(meta.kind).toBe("object");
    expect(meta.gfxId).toBe(242);
    expect(meta.mode).toBe("parts");
    expect(Object.keys(meta.anims)).toEqual([ROOT_ANIM]);
    expect(meta.dirs).toEqual({});
  });

  it("recomposition matches baked frames", async () => {
    const known = loadSpriteKnownIssues();
    const over: string[] = [];
    for (const id of index) {
      const c = candidates.find((x) => x.id === id) as ComposedCandidate;
      const res = await compareComposed(
        base,
        id,
        frames,
        c.frames,
        parityTicks(c.frames),
      );
      expect(res.length).toBe(parityTicks(c.frames).length);
      const signed = known.some((k) => k.match === composedKnownKey(id));
      for (const r of res) {
        if (r.mismatch >= MISMATCH_THRESHOLD && !signed) {
          over.push(`${id} t${r.tick}: ${(r.mismatch * 100).toFixed(2)} %`);
        }
      }
    }
    expect(over).toEqual([]);
  }, 1800000);

  it("index lists only passing objects", () => {
    const known = loadSpriteKnownIssues();
    const report = readJson<{
      objects: {
        id: number;
        bakedBytes: number;
        composedPageBytes: number;
        comparisons: { mismatch: number }[];
      }[];
    }>(path.join(base.build, "tiles-composed.json"));
    const passing = report.objects
      .filter(
        (o) =>
          o.comparisons.length > 0 &&
          // más ligero que el horneado (si no, se queda horneado)
          o.composedPageBytes < o.bakedBytes &&
          (o.comparisons.every((x) => x.mismatch < MISMATCH_THRESHOLD) ||
            known.some((k) => k.match === composedKnownKey(o.id))),
      )
      .map((o) => o.id)
      .sort((a, b) => a - b);
    expect(index).toEqual(passing);
    expect([...index].sort((a, b) => a - b)).toEqual(index);
    // cada id del índice es candidato y tiene su carpeta; no hay carpetas de más
    const dirs = fs
      .readdirSync(path.join(base.out, COMPOSED_DIR), { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => Number(d.name))
      .sort((a, b) => a - b);
    expect(dirs).toEqual(index);
    for (const id of index) {
      expect(candidates.some((c) => c.id === id)).toBe(true);
    }
  });
});

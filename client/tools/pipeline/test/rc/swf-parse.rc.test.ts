import fs from "node:fs";
import path from "node:path";

import { beforeAll, describe, expect, it } from "vitest";

import { resolvePaths } from "../../src/config";
import { parseSwf } from "../../src/swf/parse";
import { toRel, walk } from "../../src/util/fs";
import { runPool } from "../../src/util/pool";

const paths = resolvePaths({});
const RC = paths.rc;

const PARSE_WORKER = path.resolve(
  __dirname,
  "..",
  "fixtures",
  "parse-worker.ts",
);

function mustSwf(rel: string) {
  return parseSwf(fs.readFileSync(path.join(RC, ...rel.split("/"))));
}

beforeAll(() => {
  if (!fs.existsSync(RC)) {
    throw new Error(`RC no encontrado: ${RC}; define DC_RC`);
  }
});

describe("swf-parse", () => {
  it("parses 10.swf header and staticR tree", () => {
    const sw = mustSwf("clips/sprites/10.swf");
    expect(sw.exports.size).toBe(132);
    expect(sw.exports.get("staticR")).toBe(215);
    const ch = sw.characters.get(215);
    expect(ch?.kind).toBe("sprite");
    if (ch?.kind !== "sprite") return;
    expect(ch.sprite.frames.length).toBe(1);
    const placed = ch.sprite.frames[0]?.get(1);
    expect(placed?.characterId).toBe(214);
    const child = sw.characters.get(214);
    expect(child?.kind).toBe("sprite");
    if (child?.kind !== "sprite") return;
    expect(child.sprite.frameCount).toBe(21);
    expect(child.sprite.frames.length).toBe(21);
    expect(child.sprite.labels.get(6)).toBe("static");
  });

  it("parses g1.swf numeric exports", () => {
    const sw = mustSwf("clips/gfx/g1.swf");
    const ids = [...sw.exports.keys()]
      .filter((k) => /^\d+$/.test(k))
      .map(Number)
      .sort((a, b) => a - b);
    expect(ids.length).toBe(498);
    expect(ids[0]).toBe(1);
    expect(ids[ids.length - 1]).toBe(579);
  });

  it("matrix matches python reference", () => {
    const fixture = JSON.parse(
      fs.readFileSync(
        path.join(__dirname, "fixtures", "matrix-10.json"),
        "utf8",
      ),
    ) as {
      frame: number;
      depth: number;
      char: number | null;
      matrix: number[] | null;
    }[];
    const sw = mustSwf("clips/sprites/10.swf");
    const ch = sw.characters.get(214);
    expect(ch?.kind).toBe("sprite");
    if (ch?.kind !== "sprite") return;
    for (const row of fixture) {
      const placed = ch.sprite.frames[row.frame]?.get(row.depth);
      expect(placed, `f${row.frame} d${row.depth}`).toBeDefined();
      if (row.char !== null) expect(placed?.characterId).toBe(row.char);
      if (row.matrix === null) {
        expect(placed?.matrix).toBeUndefined();
        continue;
      }
      const m = placed?.matrix;
      expect(m).toBeDefined();
      if (!m) continue;
      // fixture: [sx, r0, r1, sy, tx_twips, ty_twips] de swflib.matrix()
      const expected = [
        row.matrix[0],
        row.matrix[1],
        row.matrix[2],
        row.matrix[3],
        (row.matrix[4] ?? 0) / 20,
        (row.matrix[5] ?? 0) / 20,
      ];
      for (let i = 0; i < 6; i++) {
        expect(m[i] ?? NaN).toBeCloseTo(expected[i] ?? NaN, 6);
      }
    }
  });

  it("parses every swf under RC without error", async () => {
    const files = [...walk(RC)].filter((f) => f.endsWith(".swf")).sort();
    expect(files.length).toBe(26416);
    const out = await runPool<string, { file: string; error?: string }>(
      files,
      PARSE_WORKER,
      3,
    );
    const errors = out.filter((r) => r.error !== undefined);
    expect(errors.map((r) => `${toRel(r.file, RC)}: ${r.error}`)).toEqual([]);
  });
});

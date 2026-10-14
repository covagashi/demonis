import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { stageCensus } from "../../src/census/census";
import { type PipelinePaths, resolvePaths } from "../../src/config";
import { sha1File } from "../../src/util/hash";

const base = resolvePaths({});

function tmpPaths(tag: string): PipelinePaths {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `census-${tag}-`));
  const out = path.join(root, "out");
  return {
    ...base,
    out,
    build: path.join(out, "_build"),
    cache: path.join(root, "cache"),
  };
}

describe("census-determinism", () => {
  it("census is byte-identical with jobs 1 and jobs 8", async () => {
    if (!fs.existsSync(base.rc)) {
      throw new Error(`RC no encontrado: ${base.rc}; define DC_RC`);
    }
    const p1 = tmpPaths("j1");
    await stageCensus(p1, { jobs: 1 });
    const s1 = await sha1File(path.join(p1.build, "census.json"));
    const p8 = tmpPaths("j8");
    await stageCensus(p8, {
      jobs: Number(process.env.DC_JOBS_HIGH ?? "8"),
    });
    const s8 = await sha1File(path.join(p8.build, "census.json"));
    expect(s8).toBe(s1);
  }, 3600000);
});

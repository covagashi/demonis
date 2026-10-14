import path from "node:path";
import { describe, expect, it } from "vitest";

import { runPool } from "../../src/util/pool";

const workerModule = path.resolve(
  __dirname,
  "..",
  "fixtures",
  "sleep-worker.ts",
);

describe("pool", () => {
  for (const jobs of [1, 2, 7]) {
    it(`pool returns results in input order for any job count (jobs=${jobs})`, async () => {
      const items = Array.from({ length: 40 }, (_, i) => ({
        i,
        delay: (i * 7) % 5,
      }));
      const out = await runPool<{ i: number; delay: number }, number>(
        items,
        workerModule,
        jobs,
      );
      expect(out).toEqual(items.map((x) => x.i * 2));
    });
  }
});

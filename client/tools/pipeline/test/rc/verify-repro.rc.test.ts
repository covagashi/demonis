import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { runRepro } from "../../src/verify/repro";
import { JOBS, requireRc } from "./helpers";

/**
 * Lento. `pnpm test:pipeline -- repro`. Dos ejecuciones limpias de `all` sobre una muestra
 * (`--limit 8`); la comparación completa (`pnpm pipeline verify --repro`) tarda horas.
 */
describe("verify repro", () => {
  it("two clean runs produce the same manifest", async () => {
    requireRc();
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "dc-repro-test-"));
    try {
      const r = await runRepro({ workDir: work, jobs: JOBS, limit: 8 });
      expect(r.runs[0]?.files).toBeGreaterThan(100);
      expect(r.diff.changed).toEqual([]);
      expect(r.diff.onlyA).toEqual([]);
      expect(r.diff.onlyB).toEqual([]);
      expect(r.diff.identical).toBe(true);
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  }, 3600000);
});

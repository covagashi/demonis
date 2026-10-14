import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { exportProgram } from "../../src/spells/spike/export";
import { runTrace, SPIKE_SCENARIOS } from "../../src/spells/spike/scenarios";
import { schemaErrors } from "../../src/spells/spike/schema";
import { base, requireRc } from "./helpers";

interface Golden {
  doneAt: number | null;
  endAt: number[];
  digests: string[];
}

const golden = JSON.parse(
  fs.readFileSync(
    path.join(import.meta.dirname, "fixtures", "spells-spike-golden.json"),
    "utf8",
  ),
) as Record<string, Golden>;

// Sprint 09 T1: trazas aprobadas de la máquina del spike (ADR 0001). T4 compara las de
// packages/effects-vm con estos mismos resúmenes por paso.
describe("spells spike", () => {
  it("the 5 spike programs validate against effect-program.schema.json", () => {
    requireRc();
    for (const sc of SPIKE_SCENARIOS) {
      const raw = fs.readFileSync(
        path.join(base.rc, "clips", "spells", `${sc.gfx}.swf`),
      );
      expect(schemaErrors(exportProgram(sc.gfx, raw).program)).toEqual([]);
    }
  });

  it("the 5 spike traces match the approved golden digests", () => {
    requireRc();
    for (const sc of SPIKE_SCENARIOS) {
      const raw = fs.readFileSync(
        path.join(base.rc, "clips", "spells", `${sc.gfx}.swf`),
      );
      const t = runTrace(exportProgram(sc.gfx, raw).program, sc);
      const g = golden[sc.gfx];
      expect(g, sc.gfx).toBeDefined();
      expect({ gfx: sc.gfx, doneAt: t.doneAt, endAt: t.endAt }).toEqual({
        gfx: sc.gfx,
        doneAt: g?.doneAt,
        endAt: g?.endAt,
      });
      expect(t.digests).toEqual(g?.digests);
    }
  });
});

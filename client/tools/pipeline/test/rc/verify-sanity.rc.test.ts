import { describe, expect, it } from "vitest";

import { runDataChecks } from "../../src/verify/data";
import { eventAccounting } from "../../src/verify/events";
import { loadKnown } from "../../src/verify/known";
import { validateMapsSample } from "../../src/verify/map-parity";
import { runSanity } from "../../src/verify/sanity";
import { base, requireRc } from "./helpers";
import { censusOf } from "./verify-helpers";

describe("verify sanity", () => {
  it("no texture breaks sanity rules", async () => {
    requireRc();
    const r = await runSanity(base, { known: loadKnown() });
    expect(r.textures).toBeGreaterThan(100000);
    // todo fallo está firmado en verify/known-issues.json (o explicado por el aviso de su etapa)
    expect(
      r.failures.map((f) => `${f.ruta} ${f.rule}: ${f.detail}`).slice(0, 30),
    ).toEqual([]);
    expect(r.failureCount).toBe(0);
    const now: Record<string, number> = {};
    for (const [cat, v] of Object.entries(r.byCategory)) {
      for (const [rule, n] of Object.entries(v.byRule))
        now[`${cat}/${rule}`] = n;
    }
    console.log(
      `9.4: ${r.failureCount} fallos sin listar (${JSON.stringify(now)}), ${r.knownCount} en excepciones, ${r.explainedCount} explicados`,
    );
  }, 3600000);

  it("event totals equal census calls", async () => {
    requireRc();
    const e = await eventAccounting(base, censusOf());
    expect(e.files).toBeGreaterThan(1300);
    expect(e.mismatches.slice(0, 20)).toEqual([]);
    expect(e.published + e.dead + e.orphan).toBe(e.census);
  }, 3600000);

  it("data counts are stable", () => {
    requireRc();
    const d = runDataChecks(base);
    expect(d.checks.filter((c) => !c.ok)).toEqual([]);
    expect(d.checks.length).toBeGreaterThan(40);
  });

  it("map parity sample is coherent with the published maps", () => {
    requireRc();
    expect(validateMapsSample(base)).toEqual([]);
  });
});

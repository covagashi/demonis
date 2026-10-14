import path from "node:path";

import { describe, expect, it } from "vitest";

import { loadKnown } from "../../src/verify/known";
import { CATEGORY_THRESHOLD, runOracle } from "../../src/verify/oracle";
import { loadSample } from "../../src/verify/sample";
import { base, requireRc } from "./helpers";

describe("verify oracle", () => {
  // Criterio vigente tras la revisión T5 (decisión provisional del orquestador, sprint 10): cada
  // caso por debajo del umbral de su categoría está firmado en verify/known-issues.json (sin bajar
  // de su `ssimMin`) y todos se pueden comparar con FFDec. La proporción sobre el umbral se imprime.
  it("oracle sample meets 0.97 ssim on 95 percent", async () => {
    requireRc();
    const sample = loadSample();
    expect(sample.sprites.length).toBe(50);
    expect(sample.ground.length).toBe(200);
    expect(sample.object.length).toBe(200);
    expect(sample.icons.length).toBe(50);
    const report = await runOracle(base, sample, {
      known: loadKnown(),
      reviewDir: path.join(base.build, "review", "verify"),
    });
    expect(report.threshold).toBe(0.97);
    expect(CATEGORY_THRESHOLD.ground).toBe(0.97);
    expect(
      report.cases
        .filter((c) => c.status === "error")
        .map((c) => `${c.id}: ${c.note}`),
    ).toEqual([]);
    expect(
      report.cases
        .filter((c) => c.status === "low")
        .map((c) => `${c.id}: ${c.ssim?.toFixed(4)} ${c.note ?? ""}`),
    ).toEqual([]);
    expect(report.ok).toBe(true);
    console.log(
      `9.2: ${report.atOrAbove}/${report.total} casos sobre el umbral de su categoría (${(report.rate * 100).toFixed(1)} %), ${report.cases.filter((c) => c.status === "known").length} firmados; ${report.byCategory.map((c) => `${c.category} ${c.atOrAbove}/${c.cases}`).join(", ")}`,
    );
  }, 3600000);
});

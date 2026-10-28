/**
 * Paridad de caminos contra las capturas del oráculo (sprint 11 T6). Lee
 * `fixtures/golden/move/*.jsonl` (al menos 20 `GA001` del cliente Flash en los mapas 10000, 7411
 * y 6; `flash-oracle.jsonl` trae 28, grabados el 28-oct-2026); falla con un mensaje claro si faltan. Proyecto Vitest `transport-golden`
 * (`pnpm test:golden`); `pnpm check` lo excluye. La lógica la cubre `pathParity.test.ts` con una
 * captura sintética.
 */

import { type FixtureRecord, parseRecord } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import {
  buildReport,
  fixtureMapLoader,
  formatReport,
} from "../scripts/path-parity";

const raw = import.meta.glob("../../../fixtures/golden/move/*.jsonl", {
  query: "?raw",
  import: "default",
  eager: true,
});

describe("path-parity golden", () => {
  it("path-parity golden: fixtures/golden/move has no length mismatches", () => {
    const entries = Object.entries(raw);
    expect(
      entries.length,
      "faltan capturas en fixtures/golden/move (sesión del oráculo: teletransporte a 10000, 7411 y 6 y 7 clics lejanos en cada uno)",
    ).toBeGreaterThan(0);
    const files = new Map<string, FixtureRecord[]>(
      entries.map(([path, text]) => [
        path,
        String(text)
          .split("\n")
          .filter((l) => l.trim() !== "")
          .map((l) => parseRecord(l)),
      ]),
    );
    const report = buildReport(files, fixtureMapLoader());
    const summary = formatReport(report).join("\n");
    expect(report.samples, summary).toBeGreaterThanOrEqual(20);
    expect(report.mismatches, summary).toBe(0);
  });
});

import { describe, expect, it } from "vitest";

import { goldenFiles } from "./files";
import { parseGoldenFile, parseInLines } from "./harness";

// Sprint 32, T4.3 (`OC|` y `Gf`, hallados por la prueba de resistencia de T6): cada línea `in` de
// las capturas que empieza por estos prefijos debe tener parser. Las dos capturas son reales:
// `item/update.jsonl`, de la prueba de resistencia; `fight/cellmark.jsonl`, grabada con
// `tools/bot/scripts/record-cellmark.ts` (revisión final del sprint 32, que quitó las líneas
// construidas a mano).
const PREFIXES = ["OC|", "Gf"] as const;

describe("golden item update and cell mark", () => {
  it("OC| and Gf are never unknown", () => {
    const seen = new Map<string, number>();
    const unknown: string[] = [];
    for (const [path, raw] of Object.entries(goldenFiles)) {
      const records = parseGoldenFile(raw).filter(
        (r) => r.dir === "in" && PREFIXES.some((p) => r.line.startsWith(p)),
      );
      for (const { line, packet } of parseInLines(records)) {
        const prefix = PREFIXES.find((p) => line.startsWith(p)) ?? line;
        seen.set(prefix, (seen.get(prefix) ?? 0) + 1);
        if (packet.kind === "unknown" || packet.kind === "malformed") {
          unknown.push(`${path.split("fixtures/")[1]}: ${line}`);
        }
      }
    }
    expect(unknown).toEqual([]);
    for (const p of PREFIXES) expect(seen.get(p) ?? 0, p).toBeGreaterThan(0);
  });
});

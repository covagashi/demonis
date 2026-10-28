import { describe, expect, it } from "vitest";

import { goldenFiles } from "./files";
import { parseGoldenFile, parseInLines } from "./harness";

// Sprint 32, T4.2 (huecos H08, H09, H10, H13 y H14 de docs/parity/review.md): cada línea `in` de
// las capturas reales que empieza por estos prefijos debe tener parser. Es la mitad de T4.2 del
// test `map extras are never unknown`; la de T4.1 (`world entry packets are never unknown`) vive
// en `worldEntry.test.ts`.
// `Gc` solo aparece en `fixtures/scenarios` (pelea PvM del sprint 20), no en `fixtures/golden`.
const scenarioRaw = import.meta.glob(
  "../../../../fixtures/scenarios/**/*.jsonl",
  { query: "?raw", import: "default", eager: true },
);
const sources: [string, string][] = [
  ...Object.entries(goldenFiles),
  ...Object.entries(scenarioRaw).map(([p, c]): [string, string] => [
    p,
    String(c),
  ]),
];

const PREFIXES = ["Gc", "Gt", "Oa", "GDO", "eUK"] as const;

describe("golden map extras", () => {
  it("map extras are never unknown", () => {
    const seen = new Map<string, number>();
    const unknown: string[] = [];
    for (const [path, raw] of sources) {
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
    // Las cinco familias aparecen en las capturas (si no, el test no prueba nada).
    for (const p of PREFIXES) expect(seen.get(p) ?? 0, p).toBeGreaterThan(0);
  });
});

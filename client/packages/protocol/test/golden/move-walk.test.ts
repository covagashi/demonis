import { describe, expect, it } from "vitest";

import { matchEmitCases } from "./emit-cases";
import { goldenFiles, goldenName } from "./files";
import {
  emitMismatches,
  malformedInLines,
  parseGoldenFile,
  parseInLines,
} from "./harness";

// Sprint 14, T1 paso 4: captura real de un movimiento propio (T6 e2e, `DC_RECORD_GOLDEN=1`).
const walkPath = Object.keys(goldenFiles).find(
  (p) => goldenName(p) === "move/walk.jsonl",
);

describe("golden move/walk.jsonl", () => {
  const records = parseGoldenFile(goldenFiles[walkPath ?? ""] ?? "");

  it("exists and has both directions", () => {
    expect(walkPath).toBeDefined();
    expect(records.some((r) => r.dir === "in")).toBe(true);
    expect(records.some((r) => r.dir === "out")).toBe(true);
  });

  it("parses without malformed and recognizes GA and BN", () => {
    expect(malformedInLines(records)).toEqual([]);
    const kinds = new Set(parseInLines(records).map((x) => x.packet.kind));
    expect(kinds.has("move.action")).toBe(true);
    expect(kinds.has("basic.noop")).toBe(true);
  });

  it("re-emits every out line byte-exact, GA001 GKK and YAC included", () => {
    expect(emitMismatches(records)).toEqual([]);
    const names = new Set(
      records
        .filter((r) => r.dir === "out")
        .flatMap((r) => matchEmitCases(r.line).map((m) => m.emitCase.name)),
    );
    expect([...names].sort()).toEqual([
      "out.demonis.cancelAutopilot",
      "out.move.ack",
      "out.move.request",
    ]);
  });
});

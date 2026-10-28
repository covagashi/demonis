import { describe, expect, it } from "vitest";

import { goldenFiles, goldenName } from "./files";
import { parseGoldenFile, parseInLines } from "./harness";

// Sprint 32, T4.1 (huecos H01, H02, H03, H05, H06, H07 de docs/parity/review.md): paquetes de
// entrada al juego y al mapa que `parseServer` devolvía como `unknown`.
const PREFIXES = ["eL", "ZS", "al|", "YRC", "GDD", "EW"] as const;

describe("world entry packets", () => {
  it("world entry packets are never unknown", () => {
    const seen = new Map<string, number>();
    const bad: string[] = [];
    for (const [path, raw] of Object.entries(goldenFiles)) {
      for (const { line, packet } of parseInLines(parseGoldenFile(raw))) {
        const prefix = PREFIXES.find((p) => line.startsWith(p));
        if (prefix === undefined) continue;
        seen.set(prefix, (seen.get(prefix) ?? 0) + 1);
        if (packet.kind === "unknown" || packet.kind === "malformed") {
          bad.push(
            `${goldenName(path)}: ${line.slice(0, 40)} -> ${packet.kind}`,
          );
        }
      }
    }
    expect([...seen.keys()].sort()).toEqual([...PREFIXES].sort());
    expect(bad).toEqual([]);
  });
});

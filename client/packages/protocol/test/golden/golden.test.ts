import { describe, expect, it } from "vitest";

import { goldenFiles, goldenName } from "./files";
import {
  emitMismatches,
  KNOWN_MALFORMED,
  malformedInLines,
  parseGoldenFile,
  parseInLines,
  registeredButUnknown,
} from "./harness";

const entries = Object.entries(goldenFiles).sort(([a], [b]) =>
  a.localeCompare(b),
);

// Sin capturas (el sprint 01 las deja pendientes del usuario) el glob devuelve {}.
if (entries.length === 0) {
  it("no goldens yet", () => {
    expect(typeof goldenFiles).toBe("object");
    expect(Object.keys(goldenFiles)).toEqual([]);
  });
}

for (const [path, raw] of entries) {
  describe(goldenName(path), () => {
    const records = parseGoldenFile(raw);

    it("in lines parse without malformed", () => {
      expect(
        malformedInLines(records, KNOWN_MALFORMED[goldenName(path)]),
      ).toEqual([]);
    });

    it("registered prefixes never return unknown", () => {
      expect(registeredButUnknown(records)).toEqual([]);
    });

    it("matches snapshot", () => {
      expect(parseInLines(records).map((x) => x.packet)).toMatchSnapshot();
    });

    it("out lines re-emit byte-exact", () => {
      expect(emitMismatches(records)).toEqual([]);
    });
  });
}

import { describe, expect, it } from "vitest";

import { serializeRecord } from "../../src/fixtures/c9";
import { coverageTable, REQUIRED_PREFIXES } from "./coverage";

const rec = (dir: "in" | "out", line: string) =>
  serializeRecord({ t: 0, dir, s: "h1", ch: "login", line });

const file = (...records: string[]) => `${records.join("\n")}\n`;

describe("coverageTable", () => {
  it("counts in lines by their first three characters", () => {
    const { rows } = coverageTable({
      a: file(
        rec("in", "HCabcdef"),
        rec("in", "HGxyz"),
        rec("in", "HG"),
        rec("in", "ZZZ123"),
        rec("in", "ZZZ456"),
        rec("out", "Af"),
      ),
    });
    expect(rows).toEqual([
      { key: "ZZZ", count: 2, registered: false },
      { key: "HCa", count: 1, registered: true },
      { key: "HG", count: 1, registered: true },
      { key: "HGx", count: 1, registered: true },
    ]);
  });

  it("merges several files and ignores out lines and the policy", () => {
    const { rows } = coverageTable({
      a: file(rec("in", "<?xml version"), rec("in", "AlK1"), rec("out", "AX2")),
      b: file(rec("in", "AlK0"), rec("in", "AlEf")),
    });
    expect(rows).toEqual([
      { key: "AlK", count: 2, registered: true },
      { key: "AlE", count: 1, registered: true },
    ]);
  });

  it("reports every required prefix as missing when there are no goldens", () => {
    const { rows, missing, table } = coverageTable({});
    expect(rows).toEqual([]);
    expect(missing).toEqual([...REQUIRED_PREFIXES]);
    expect(table).toBe("prefijo | apariciones | registrado");
  });

  it("reports only the prefixes that do not appear", () => {
    const present = REQUIRED_PREFIXES.filter((p) => p !== "BAT" && p !== "As");
    const { missing } = coverageTable({
      a: file(...present.map((p) => rec("in", `${p}0`))),
    });
    expect(missing).toEqual(
      ["As", "BAT"].sort(
        (a, b) => REQUIRED_PREFIXES.indexOf(a) - REQUIRED_PREFIXES.indexOf(b),
      ),
    );
  });

  it("prints the registered column as si/no", () => {
    const { table } = coverageTable({
      a: file(rec("in", "zZ|+1"), rec("in", "GDK")),
    });
    expect(table).toContain('"zZ|" | 1 | no');
    expect(table).toContain('"GDK" | 1 | si');
  });
});

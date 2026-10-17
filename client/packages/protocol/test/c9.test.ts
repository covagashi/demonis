import { describe, expect, it } from "vitest";
import type { FixtureChannel, FixtureRecord } from "../src/fixtures/c9";
import {
  anonymizeRecord,
  lintRecord,
  parseRecord,
  serializeRecord,
} from "../src/fixtures/c9";

const rec = (
  over: Omit<Partial<FixtureRecord>, "ch"> & {
    ch?: FixtureChannel | undefined;
  } = {},
): FixtureRecord => {
  const { ch, ...rest } = over;
  const r: FixtureRecord = {
    t: 1534,
    dir: "in",
    s: "h1",
    line: "HCabcdefghijklmnopqrstuvwxyzabcdef",
    ...rest,
  };
  if (ch !== undefined) r.ch = ch;
  else if (!("ch" in over)) r.ch = "login";
  return r;
};

describe("c9", () => {
  it("c9 round-trips a record", () => {
    const r = rec({ ch: "game", line: "GDM|10298|2510931207|aabbcc" });
    const line = serializeRecord(r);
    expect(line).toBe(
      '{"t":1534,"dir":"in","s":"h1","ch":"game","line":"GDM|10298|2510931207|aabbcc"}',
    );
    expect(parseRecord(line)).toEqual(r);
  });

  it("c9 serializes without ch when absent", () => {
    const line = serializeRecord(rec({ ch: undefined, line: "Ax" }));
    expect(line).toBe('{"t":1534,"dir":"in","s":"h1","line":"Ax"}');
    expect(parseRecord(line)).toEqual(rec({ ch: undefined, line: "Ax" }));
  });

  it("c9 parse rejects non-json with position info", () => {
    expect(() => parseRecord("{no json")).toThrowError(/JSON invalido/);
    expect(() =>
      parseRecord('{"t":1,"dir":"in","s":"h1","line":"x","zzz":1}'),
    ).toThrowError(/clave desconocida/);
  });

  it("c9 anonymizes #1 password", () => {
    const r = rec({ dir: "out", line: "#1NIOMPWQTRZ" });
    expect(anonymizeRecord(r).line).toBe("#1<REDACTED>");
    const other = rec({ dir: "out", line: "dctest1" });
    expect(anonymizeRecord(other)).toBe(other);
  });

  it("c9 anonymizes secret answer in AD", () => {
    const r = rec({ dir: "out", ch: "game", line: "AD38|DELETE" });
    expect(anonymizeRecord(r).line).toBe("AD38|<REDACTED>");
    const untouched = rec({ dir: "in", line: "AD38|DELETE" });
    expect(anonymizeRecord(untouched)).toBe(untouched);
  });

  it("c9 replaces IPs in Im0152 and Im0153", () => {
    expect(
      anonymizeRecord(rec({ ch: "game", line: "Im0152;2510931207~172.18.0.1" }))
        .line,
    ).toBe("Im0152;2510931207~0.0.0.0");
    expect(
      anonymizeRecord(rec({ ch: "game", line: "Im0153;10.20.30.40" })).line,
    ).toBe("Im0153;0.0.0.0");
    const out = rec({ dir: "out", line: "Im0153;10.20.30.40" });
    expect(anonymizeRecord(out)).toBe(out);
  });

  it("c9 anonymizes extra secrets of length >= 3", () => {
    const r = rec({ dir: "out", line: "cuentaSecreta" });
    expect(anonymizeRecord(r, ["cuentaSecreta"]).line).toBe("<REDACTED>");
    expect(anonymizeRecord(r, ["xy"]).line).toBe("cuentaSecreta");
  });

  it("c9 extra secrets only match whole tokens", () => {
    const acc = rec({ dir: "out", line: "dctest1" });
    expect(anonymizeRecord(acc, ["dctest"]).line).toBe("dctest1");
    const chat = rec({ dir: "out", line: "BM*|mi clave es dctest|" });
    expect(anonymizeRecord(chat, ["dctest"]).line).toBe(
      "BM*|mi clave es <REDACTED>|",
    );
    const re = rec({ dir: "out", line: "a.b+c y a.b+c" });
    expect(anonymizeRecord(re, ["a.b+c"]).line).toBe("<REDACTED> y <REDACTED>");
  });

  it("c9 lint ignores #1 in incoming item effects", () => {
    expect(
      lintRecord(
        rec({
          dir: "in",
          line: "ASK|38|Dcuno|1|8|0|80|-1|-1|-1|650f6~9a9~1~~7e#1#0#0#0d0+1",
        }),
      ),
    ).toHaveLength(0);
  });

  it("c9 lint rejects unredacted #1", () => {
    expect(
      lintRecord(rec({ dir: "out", line: "#1NIOMPWQTRZ" })),
    ).not.toHaveLength(0);
    expect(lintRecord(rec({ dir: "out", line: "#1<REDACTED>" }))).toHaveLength(
      0,
    );
  });

  it("c9 lint rejects foreign IPv4", () => {
    expect(lintRecord(rec({ line: "Im0153;172.18.0.1" }))).not.toHaveLength(0);
    expect(lintRecord(rec({ line: "AYK127.0.0.1:15555;17" }))).toHaveLength(0);
    expect(lintRecord(rec({ line: "Im0153;0.0.0.0" }))).toHaveLength(0);
  });

  it("c9 lint rejects bad fields", () => {
    expect(lintRecord(rec({ t: -1 }))).not.toHaveLength(0);
    expect(lintRecord(rec({ s: "" }))).not.toHaveLength(0);
    expect(lintRecord(rec({ line: "a\nb" }))).not.toHaveLength(0);
    expect(lintRecord(rec({ line: "a\0b" }))).not.toHaveLength(0);
    expect(
      lintRecord(rec({ ch: "web" as unknown as FixtureChannel })),
    ).not.toHaveLength(0);
  });
});

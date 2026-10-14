import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseRecord } from "@dc/protocol";
import { describe, expect, it } from "vitest";
import { cutFixture } from "../src/cut";

const RAW = [
  '{"t":100,"dir":"in","s":"h3","ch":"login","line":"HCabc"}',
  '{"t":110,"dir":"out","s":"h3","ch":"login","line":"dctest1"}',
  '{"t":120,"dir":"out","s":"h3","ch":"login","line":"#1SECRETO"}',
  '{"t":130,"dir":"in","s":"h5","ch":"login","line":"HCdef"}',
  '{"t":140,"dir":"out","s":"h3","ch":"game","line":"AT17"}',
  '{"t":150,"dir":"in","s":"h5","ch":"login","line":"AlK0"}',
].join("\n");

function tmpRaw(): { dir: string; path: string } {
  const dir = mkdtempSync(join(tmpdir(), "oracle-cut-"));
  const path = join(dir, "raw.jsonl");
  writeFileSync(path, `${RAW}\n`, "utf8");
  return { dir, path };
}

describe("cut", () => {
  it("cut relabels sessions and rebases time", () => {
    const { dir, path } = tmpRaw();
    const out = join(dir, "out.jsonl");
    const res = cutFixture({ raw: path, sessions: ["h3", "h5"], out });
    expect(res.problems).toHaveLength(0);
    expect(res.written).toBe(6);
    const recs = readFileSync(out, "utf8")
      .split("\n")
      .filter((l) => l !== "")
      .map(parseRecord);
    expect(recs.map((r) => r.s)).toEqual(["h1", "h1", "h1", "h2", "h1", "h2"]);
    expect(recs[0]?.t).toBe(0);
    expect(recs.map((r) => r.t)).toEqual([0, 10, 20, 30, 40, 50]);
    expect(recs[2]?.line).toBe("#1<REDACTED>");
  });

  it("cut filters by channel and line range", () => {
    const { dir, path } = tmpRaw();
    const out = join(dir, "out.jsonl");
    const res = cutFixture({ raw: path, sessions: ["h3"], ch: "game", out });
    expect(res.written).toBe(1);
    const recs = readFileSync(out, "utf8")
      .split("\n")
      .filter((l) => l !== "")
      .map(parseRecord);
    expect(recs[0]?.line).toBe("AT17");
    const res2 = cutFixture({
      raw: path,
      sessions: ["h3"],
      from: 2,
      to: 3,
      out,
    });
    expect(res2.written).toBe(2);
  });
});

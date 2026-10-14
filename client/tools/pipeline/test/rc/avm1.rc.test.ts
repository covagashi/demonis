import fs from "node:fs";
import path from "node:path";

import { beforeAll, describe, expect, it } from "vitest";

import { resolvePaths } from "../../src/config";
import { runPool } from "../../src/util/pool";

const paths = resolvePaths({});
const RC = paths.rc;

const CALLS_WORKER = path.resolve(
  __dirname,
  "..",
  "fixtures",
  "calls-worker.ts",
);

interface CallsResult {
  file: string;
  calls: Record<string, number>;
  ops: Record<string, number>;
  clipEvents: Record<string, number>;
  error?: string;
}

const base = (p: string): string => p.split(/[\\/]/).pop() ?? p;

function swfIn(dirRel: string): string[] {
  const dir = path.join(RC, ...dirRel.split("/"));
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".swf"))
    .sort()
    .map((f) => path.join(dir, f));
}

let sprites: CallsResult[];
let spells: CallsResult[];

beforeAll(async () => {
  if (!fs.existsSync(RC)) {
    throw new Error(`RC no encontrado: ${RC}; define DC_RC`);
  }
  sprites = await runPool<string, CallsResult>(
    swfIn("clips/sprites"),
    CALLS_WORKER,
    3,
  );
  spells = await runPool<string, CallsResult>(
    swfIn("clips/spells"),
    CALLS_WORKER,
    3,
  );
}, 600000);

function byName(rs: CallsResult[]): Map<string, CallsResult> {
  return new Map(rs.map((r) => [base(r.file), r]));
}

describe("avm1", () => {
  it("calls census on clips/sprites matches research totals", () => {
    const totals = new Map<string, { n: number; files: number }>();
    for (const r of sprites) {
      for (const [k, v] of Object.entries(r.calls)) {
        const t = totals.get(k) ?? { n: 0, files: 0 };
        t.n += v;
        t.files += 1;
        totals.set(k, t);
      }
    }
    const expectTotals: Record<string, [number, number]> = {
      "SOMA.playSound": [14499, 815],
      "GAC.applyColor": [13334, 406],
      "GAC.applyAnim": [12748, 966],
      "GAC.applyEnd": [5928, 855],
      "GAC.applyAccessory": [3455, 193],
      GoToLabel: [1358, 310],
      "GAC.registerChevauchor": [51, 9],
      "GAC.registerCarried": [21, 10],
      "Object.registerClass": [7757, 63],
    };
    for (const [k, [n, f]] of Object.entries(expectTotals)) {
      expect(totals.get(k), k).toEqual({ n, files: f });
    }
  });

  it("calls per file match python dumpcalls", () => {
    const fixture = JSON.parse(
      fs.readFileSync(
        path.join(__dirname, "fixtures", "dumpcalls-sprites.json"),
        "utf8",
      ),
    ) as Record<string, Record<string, number>>;
    const m = byName(sprites);
    const diffs: string[] = [];
    for (const [name, expected] of Object.entries(fixture)) {
      const r = m.get(name);
      if (!r) {
        diffs.push(`${name}: falta`);
        continue;
      }
      try {
        expect(r.calls).toEqual(expected);
      } catch {
        diffs.push(name);
      }
    }
    expect(diffs).toEqual([]);
  });

  it("opcode census on clips/spells matches spellops.txt", () => {
    const txt = fs.readFileSync(
      path.resolve(__dirname, "..", "..", "reference", "out", "spellops.txt"),
      "utf8",
    );
    const expected = new Map<string, [number, number]>();
    for (const line of txt.split("\n")) {
      const m = line.match(/^ {2}(\S+)\s+(\d+)\s+(\d+)\s*$/);
      if (m) expected.set(m[1] as string, [Number(m[2]), Number(m[3])]);
    }
    expect(expected.size).toBe(37);
    const clip = txt.match(/clip events \(flags hex\): (.+)$/m);
    expect(clip?.[1]).toContain("'1', 523");
    expect(clip?.[1]).toContain("'2', 394");

    const opTotals = new Map<string, { n: number; files: number }>();
    const clipEvents = new Map<string, number>();
    for (const r of spells) {
      expect(r.error).toBeUndefined();
      for (const [op, n] of Object.entries(r.ops)) {
        const t = opTotals.get(op) ?? { n: 0, files: 0 };
        t.n += n;
        t.files += 1;
        opTotals.set(op, t);
      }
      for (const [f, n] of Object.entries(r.clipEvents)) {
        clipEvents.set(f, (clipEvents.get(f) ?? 0) + n);
      }
    }
    for (const [op, [n, f]] of expected) {
      const got = opTotals.get(op);
      expect(got, op).toEqual({ n, files: f });
    }
    // ningún opcode extra
    for (const op of opTotals.keys()) {
      expect(expected.has(op), `extra ${op}`).toBe(true);
    }
    expect(clipEvents.get("1")).toBe(523);
    expect(clipEvents.get("2")).toBe(394);
  });
});

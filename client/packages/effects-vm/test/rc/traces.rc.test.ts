/**
 * Sprint 09 T4: trazas de la máquina de efectos contra los programas que exporta el pipeline.
 * Proyecto RC (`effects-vm-rc`): fuera de `pnpm check`, porque los programas salen de los SWF de
 * `../Demonis`. Lee los `program.json` de la etapa `spells` (`OUT/spells/<gfx>/program.json`, T3);
 * si no existen, los genera con el exportador del spike en `BUILD/review/spells/programs/`
 * (`tools/pipeline/src/spells/spike/run.ts programs`). `DC_PROGRAMS_DIR` fuerza un directorio con
 * el formato del spike (`<gfx>.program.json` e `index.json`).
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import type { EffectProgram } from "../../src/index";
import {
  defaultScenario,
  runTrace,
  SPIKE_SCENARIOS,
} from "../support/scenarios";

const ROOT = path.resolve(import.meta.dirname, "..", "..", "..", "..");
const OUT_SPELLS = path.join(ROOT, "assets-out", "spells");
const SPIKE_DIR = path.join(
  ROOT,
  "assets-out",
  "_build",
  "review",
  "spells",
  "programs",
);
const FORCED_DIR = process.env.DC_PROGRAMS_DIR;
/** `OUT/spells` (T3) salvo que se fuerce otro directorio o falte */
const USE_OUT =
  FORCED_DIR === undefined &&
  fs.existsSync(path.join(OUT_SPELLS, "index.json"));
const PROGRAMS_DIR = FORCED_DIR ?? SPIKE_DIR;
const GOLDEN = path.join(
  ROOT,
  "tools",
  "pipeline",
  "test",
  "rc",
  "fixtures",
  "spells-spike-golden.json",
);

type SpellIndex = Record<string, { cls: string; hasProgram: boolean }>;

function ensurePrograms(): void {
  if (USE_OUT || fs.existsSync(path.join(PROGRAMS_DIR, "index.json"))) return;
  execFileSync(
    process.execPath,
    ["--import", "tsx", "src/spells/spike/run.ts", "programs"],
    { cwd: path.join(ROOT, "tools", "pipeline"), stdio: "pipe" },
  );
}

function loadProgram(gfx: string): EffectProgram {
  ensurePrograms();
  const file = USE_OUT
    ? path.join(OUT_SPELLS, gfx, "program.json")
    : path.join(PROGRAMS_DIR, `${gfx}.program.json`);
  return JSON.parse(fs.readFileSync(file, "utf8")) as EffectProgram;
}

function spellIndex(): SpellIndex {
  return JSON.parse(
    fs.readFileSync(path.join(OUT_SPELLS, "index.json"), "utf8"),
  ) as SpellIndex;
}

/** Los 145 procedurales. */
function proceduralList(): string[] {
  ensurePrograms();
  if (USE_OUT) {
    return Object.entries(spellIndex())
      .filter(([, e]) => e.cls === "procedural")
      .map(([g]) => g);
  }
  return JSON.parse(
    fs.readFileSync(path.join(PROGRAMS_DIR, "index.json"), "utf8"),
  ) as string[];
}

/** Recorre 3 semillas y 4 ángulos con el displayType de los exports. */
function sweep(list: readonly string[]): {
  runs: number;
  removed: number;
  ended: number;
  neither: string[];
  unknown: string[];
} {
  let runs = 0;
  let removed = 0;
  let ended = 0;
  const neither: string[] = [];
  const unknown: string[] = [];
  for (const gfx of list) {
    const program = loadProgram(gfx);
    for (const seed of [7, 8, 9]) {
      for (const angle of [0, 90, 180, 270]) {
        const sc = defaultScenario(gfx, program, seed, angle);
        const t = runTrace(program, sc);
        runs += 1;
        const timedOut = t.steps.some((s) =>
          s.ev?.some((e) => e.type === "timeout"),
        );
        const gone = t.doneAt !== null && !timedOut;
        if (gone) removed += 1;
        if (t.endAt.length) ended += 1;
        if (!gone && !t.endAt.length)
          neither.push(`${gfx}/${sc.inputs.displayType}/${seed}/${angle}`);
        // nada de opcodes ni métodos de máquina sin implementar
        for (const k of Object.keys(t.vm.diag.warnings))
          if (/^(getProperty|setProperty)\d+$/.test(k) || k === "queueOverflow")
            unknown.push(`${gfx}:${k}`);
      }
    }
  }
  return { runs, removed, ended, neither, unknown };
}

interface Golden {
  doneAt: number | null;
  endAt: number[];
  digests: string[];
}

describe("effects-vm traces", () => {
  it("5 spike effects match the approved golden traces", () => {
    const golden = JSON.parse(fs.readFileSync(GOLDEN, "utf8")) as Record<
      string,
      Golden
    >;
    expect(SPIKE_SCENARIOS.map((s) => s.gfx)).toEqual([
      "2906",
      "1203",
      "2900",
      "101",
      "1013",
    ]);
    for (const sc of SPIKE_SCENARIOS) {
      const g = golden[sc.gfx];
      expect(g, sc.gfx).toBeDefined();
      const t = runTrace(loadProgram(sc.gfx), sc);
      expect({ gfx: sc.gfx, doneAt: t.doneAt, endAt: t.endAt }).toEqual({
        gfx: sc.gfx,
        doneAt: g?.doneAt,
        endAt: g?.endAt,
      });
      expect(t.digests.length, sc.gfx).toBe(g?.digests.length);
      expect(t.digests, sc.gfx).toEqual(g?.digests);
    }
  });

  it("every procedural effect finishes or ends before 1200 steps", () => {
    const list = proceduralList();
    expect(list).toHaveLength(145);
    const r = sweep(list);
    expect(r.runs).toBe(1740);
    expect(r.neither).toEqual([]);
    expect(r.unknown).toEqual([]);
    // cifras medidas en el spike (ADR 0001): 1692 acaban borrándose, 1188 llaman a `end`
    expect(r.removed).toBe(1692);
    expect(r.ended).toBe(1188);
  });

  it("every needsProgram effect finishes or ends before 1200 steps", () => {
    // T5: los 9 paramétricos desviados y los 76 horneados aproximados (`special` o `random`)
    expect(USE_OUT, "falta assets-out/spells: pnpm pipeline spells").toBe(true);
    const list = Object.entries(spellIndex())
      .filter(([, e]) => e.hasProgram && e.cls !== "procedural")
      .map(([g]) => g);
    expect(list).toHaveLength(85);
    const r = sweep(list);
    expect(r.runs).toBe(85 * 12);
    expect(r.neither).toEqual([]);
    expect(r.unknown).toEqual([]);
  });
});

import fs from "node:fs";
import path from "node:path";

import { beforeAll, describe, expect, it } from "vitest";

import type { Census, CensusFile } from "../../src/census/types";
import type { EffectProgram } from "../../src/spells/ir";
import {
  CENSUS_OPCODES,
  missingAttachTargets,
  programOps,
  programPieces,
} from "../../src/spells/program-analysis";
import { texName } from "../../src/spells/program-pieces";
import { validateSpellMeta } from "../../src/spells/schema";
import { schemaErrors } from "../../src/spells/spike/schema";
import {
  isProgramSymbol,
  SPELL_META_FILE,
  SPELL_PROGRAM_FILE,
  type SpellMeta,
} from "../../src/spells/types";
import { base, readJson } from "./helpers";

/** Cede el turno: vitest se comunica con su worker por RPC y los recorridos largos lo bloquean. */
const tick = (): Promise<void> => new Promise((r) => setImmediate(r));

/** Paramétricos que T2 desvió a programa (`needsProgram`). */
const DIVERTED = [
  "2022",
  "604",
  "612",
  "709",
  "805",
  "807",
  "814",
  "912",
  "2045",
];

/**
 * Horneados aproximados que llevan además programa (T5): todo efecto no procedural con `special` o
 * `randomized`, salvo los sprites huérfanos `1056` y `1481`.
 */
const APPROXIMATE_COUNT = 76;

let procedural: CensusFile[];

const stemOf = (f: CensusFile): string => path.basename(f.path, ".swf");
const dirOf = (stem: string): string => path.join(base.out, "spells", stem);
const loadProgram = (stem: string): EffectProgram =>
  readJson<EffectProgram>(path.join(dirOf(stem), SPELL_PROGRAM_FILE));

/** Todos los efectos con programa según `index.json` (procedurales, desviados y aproximados). */
function withPrograms(): string[] {
  const index = readJson<Record<string, { hasProgram: boolean }>>(
    path.join(base.out, "spells", "index.json"),
  );
  return Object.entries(index)
    .filter(([, e]) => e.hasProgram)
    .map(([stem]) => stem);
}

beforeAll(() => {
  if (!fs.existsSync(path.join(base.out, "spells"))) {
    throw new Error("falta assets-out/spells: ejecuta `pnpm pipeline spells`");
  }
  const census = readJson<Census>(path.join(base.build, "census.json"));
  procedural = census.files.filter(
    (f) => f.category === "spell" && f.spell?.cls === "procedural",
  );
});

describe("spells program", () => {
  it("145 procedural effects have a valid program", async () => {
    expect(procedural).toHaveLength(145);
    const bad: string[] = [];
    for (const f of procedural) {
      await tick();
      const stem = stemOf(f);
      const dir = dirOf(stem);
      const metaPath = path.join(dir, SPELL_META_FILE);
      if (!fs.existsSync(metaPath)) {
        bad.push(`${stem}: falta meta.json`);
        continue;
      }
      const meta = readJson<SpellMeta>(metaPath);
      const v = validateSpellMeta(meta);
      if (!v.ok) {
        bad.push(`${stem}: meta ${v.errors.slice(0, 2).join("; ")}`);
        continue;
      }
      if (meta.cls !== "procedural") bad.push(`${stem}: cls ${meta.cls}`);
      if (meta.pattern !== f.spell?.pattern) bad.push(`${stem}: pattern`);
      if (meta.sourceSha1 !== f.sha1) bad.push(`${stem}: sourceSha1`);
      if (meta.program !== SPELL_PROGRAM_FILE) bad.push(`${stem}: program`);
      if (!Object.values(meta.symbols).every(isProgramSymbol))
        bad.push(`${stem}: símbolos horneados en un procedural`);

      const program = loadProgram(stem);
      const errs = schemaErrors(program);
      if (errs.length > 0) {
        bad.push(`${stem}: esquema ${errs.slice(0, 2).join("; ")}`);
        continue;
      }
      if (program.gfx !== stem) bad.push(`${stem}: gfx ${program.gfx}`);
      if (program.swfVersion !== meta.swfVersion) bad.push(`${stem}: versión`);
      if (
        program.root.frames !== (meta.symbols.root as { frames: number }).frames
      )
        bad.push(`${stem}: frames de la raíz`);

      // toda hoja que puede pintar el programa está en el atlas
      const frames = new Set<string>();
      for (const a of meta.atlases) {
        const sheet = readJson<{ frames: Record<string, unknown> }>(
          path.join(dir, a),
        );
        for (const n of Object.keys(sheet.frames)) frames.add(n);
      }
      const missing = programPieces(program)
        .map(texName)
        .filter((n) => !frames.has(n));
      if (missing.length > 0) {
        bad.push(`${stem}: sin textura ${missing.slice(0, 3).join(",")}`);
      }
    }
    expect(bad).toEqual([]);

    // los 9 paramétricos desviados también llevan programa, y el índice lo dice
    const index = readJson<
      Record<string, { cls: string; hasProgram: boolean }>
    >(path.join(base.out, "spells", "index.json"));
    for (const stem of DIVERTED) {
      const meta = readJson<SpellMeta>(path.join(dirOf(stem), SPELL_META_FILE));
      expect(meta.needsProgram, stem).toBe(true);
      expect(meta.program, stem).toBe(SPELL_PROGRAM_FILE);
      expect(schemaErrors(loadProgram(stem)), stem).toEqual([]);
      expect(index[stem]?.hasProgram, stem).toBe(true);
    }
    // T5: los horneados aproximados también, y solo ellos
    const approximate: string[] = [];
    for (const [stem, e] of Object.entries(index)) {
      if (e.cls === "procedural" || DIVERTED.includes(stem)) continue;
      const meta = readJson<SpellMeta>(path.join(dirOf(stem), SPELL_META_FILE));
      const rough = meta.special || meta.randomized === true;
      const orphan = stem === "1056" || stem === "1481";
      expect(e.hasProgram, stem).toBe(rough && !orphan);
      if (e.hasProgram) {
        expect(meta.needsProgram, stem).toBe(true);
        expect(schemaErrors(loadProgram(stem)), stem).toEqual([]);
        approximate.push(stem);
      }
    }
    expect(approximate).toHaveLength(APPROXIMATE_COUNT);

    // T5: los botones se exportan como sprites de su estado up (1214: 3 botones con una forma)
    const p1214 = loadProgram("1214");
    for (const id of ["138", "149", "156"]) {
      expect(p1214.leaves[id], id).toBeUndefined();
      expect(p1214.sprites[id]?.frames, id).toBe(1);
    }
    expect(
      Object.values(p1214.leaves).filter((l) => l.kind === "button"),
    ).toEqual([]);
    const withProgram = Object.values(index).filter((e) => e.hasProgram);
    expect(withProgram).toHaveLength(145 + DIVERTED.length + APPROXIMATE_COUNT);
  });

  it("every attachMovie target symbol is exported", async () => {
    // Único caso conocido: `cercle` en 911.swf, que tampoco existe en el SWF (attachMovie no hace
    // nada en Flash).
    const stems = withPrograms();
    const missing: Record<string, string[]> = {};
    for (const stem of stems) {
      await tick();
      const m = missingAttachTargets(loadProgram(stem));
      if (m.length > 0) missing[stem] = m;
    }
    expect(missing).toEqual({ "911": ["cercle"] });
    expect(Object.keys(loadProgram("911").exports)).not.toContain("cercle");
  });

  it("programs use only the 37 known opcodes", async () => {
    // Los 145 procedurales usan 34 de los 37 opcodes del censo (A §6.3): faltan `ConstantPool` y
    // `EndFunction`, que el exportador resuelve, y `GoToLabel`, que solo aparece en los efectos de
    // línea de tiempo. El IR admite 59 en total (T1: sprites `special` y librerías de objetos).
    // Con los 85 no procedurales que llevan programa (T5) entra `GoToLabel`: 35.
    const proc = new Set(procedural.map(stemOf));
    const used = new Set<string>();
    const usedProc = new Set<string>();
    for (const stem of withPrograms()) {
      await tick();
      for (const op of Object.keys(programOps(loadProgram(stem)))) {
        used.add(op);
        if (proc.has(stem)) usedProc.add(op);
      }
    }
    const unknown = [...used].filter((o) => !CENSUS_OPCODES.includes(o));
    expect(unknown).toEqual([]);
    expect(CENSUS_OPCODES).toHaveLength(37);
    expect(usedProc.size).toBe(34);
    expect([...used].filter((o) => !usedProc.has(o))).toEqual(["GoToLabel"]);
  });
});

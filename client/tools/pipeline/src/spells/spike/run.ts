/**
 * Runner del spike (sprint 09 T1). Uso, desde `tools/pipeline`:
 *
 *   npx tsx src/spells/spike/run.ts traces     # IR y trazas de los 5 efectos en BUILD/review/spells/spike/
 *   npx tsx src/spells/spike/run.ts perf       # tiempo por paso con 3 efectos a la vez
 *   npx tsx src/spells/spike/run.ts coverage   # los 145 procedurales: exportación y ejecución
 *   npx tsx src/spells/spike/run.ts programs   # program.json de los 145 procedurales en BUILD/review/spells/programs/ (entrada de los tests de packages/effects-vm)
 *   npx tsx src/spells/spike/run.ts all        # traces + perf + coverage
 */
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

import { resolvePaths } from "../../config";
import { exportProgram } from "./export";
import type { EffectProgram } from "./ir";
import {
  defaultScenario,
  runTrace,
  type Scenario,
  SPIKE_SCENARIOS,
  startScenario,
} from "./scenarios";
import { schemaErrors } from "./schema";
import { MAX_STEPS } from "./vm";

const paths = resolvePaths({});
const OUT_DIR = path.join(paths.build, "review", "spells", "spike");
const SPELLS = path.join(paths.rc, "clips", "spells");

function loadProgram(gfx: string): EffectProgram {
  return exportProgram(gfx, fs.readFileSync(path.join(SPELLS, `${gfx}.swf`)))
    .program;
}

function writeJson(file: string, data: unknown): number {
  const txt = `${JSON.stringify(data)}\n`;
  fs.writeFileSync(file, txt);
  return txt.length;
}

function traces(): void {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const golden: Record<string, unknown> = {};
  for (const sc of SPIKE_SCENARIOS) {
    const program = loadProgram(sc.gfx);
    const pBytes = writeJson(
      path.join(OUT_DIR, `${sc.gfx}.program.json`),
      program,
    );
    const errs = schemaErrors(program);
    if (errs.length)
      throw new Error(`${sc.gfx} fuera de esquema: ${errs.join("; ")}`);
    const t = runTrace(program, sc);
    const again = runTrace(program, sc);
    const other = runTrace(program, {
      ...sc,
      inputs: { ...sc.inputs, seed: 2 },
    });
    const deterministic = again.digests.join() === t.digests.join();
    const seedMatters = other.digests.join() !== t.digests.join();
    const { vm, ...data } = t;
    const tBytes = writeJson(path.join(OUT_DIR, `${sc.gfx}.trace.json`), data);
    fs.writeFileSync(
      path.join(OUT_DIR, `${sc.gfx}.trace.txt`),
      data.steps
        .map(
          (s) =>
            `${String(s.s).padStart(4)} ${String(s.c.length).padStart(3)} clips${
              s.ev ? `  ${s.ev.map((e) => JSON.stringify(e)).join(" ")}` : ""
            }`,
        )
        .join("\n"),
    );
    golden[sc.gfx] = {
      inputs: sc.inputs,
      target: sc.target ?? null,
      doneAt: t.doneAt,
      endAt: t.endAt,
      events: t.steps.flatMap((s) =>
        (s.ev ?? []).map((e) => ({ s: s.s, ...e })),
      ),
      digests: t.digests,
    };
    console.log(
      `${sc.gfx}: ${t.steps.length} pasos, fin ${t.doneAt ?? "-"}, end ${t.endAt.join(",") || "-"}, máx ${t.maxClips} hojas, ` +
        `program ${(pBytes / 1024).toFixed(1)} KB (gzip ${(gzipSync(JSON.stringify(program)).length / 1024).toFixed(1)} KB), ` +
        `traza ${(tBytes / 1024).toFixed(0)} KB, determinista ${deterministic}, semilla cuenta ${seedMatters}, ` +
        `instr ${vm.diag.instructions}, avisos ${JSON.stringify(vm.diag.warnings)}, sin resolver ${JSON.stringify(vm.diag.unresolved)}`,
    );
  }
  writeJson(path.join(OUT_DIR, "golden.json"), golden);
}

function perf(): void {
  const set = ["2900", "2906", "101"];
  const scs = set.map(
    (g) => SPIKE_SCENARIOS.find((s) => s.gfx === g) as Scenario,
  );
  const programs = scs.map((s) => loadProgram(s.gfx));
  const rounds = 5;
  const times: number[] = [];
  let maxLeaves = 0;
  for (let r = 0; r < rounds; r++) {
    const vms = scs.map((s, i) =>
      startScenario(programs[i] as EffectProgram, {
        ...s,
        inputs: { ...s.inputs, seed: 100 + r },
      }),
    );
    for (let step = 0; step < 400; step++) {
      const t0 = performance.now();
      let leaves = 0;
      for (const vm of vms) leaves += vm.step().clips.length;
      const dt = performance.now() - t0;
      if (r > 0) times.push(dt);
      maxLeaves = Math.max(maxLeaves, leaves);
    }
  }
  times.sort((a, b) => a - b);
  const q = (p: number) =>
    times[Math.min(times.length - 1, Math.floor(p * times.length))] ?? 0;
  const res = {
    effects: set,
    steps: times.length,
    p50ms: +q(0.5).toFixed(3),
    p95ms: +q(0.95).toFixed(3),
    p99ms: +q(0.99).toFixed(3),
    maxms: +q(1).toFixed(3),
    maxLeaves,
  };
  fs.mkdirSync(OUT_DIR, { recursive: true });
  writeJson(path.join(OUT_DIR, "perf.json"), res);
  console.log("perf", JSON.stringify(res));
}

interface CensusFile {
  path: string;
  category: string;
  spell?: { cls: string };
}

function coverage(): void {
  const census = JSON.parse(
    fs.readFileSync(path.join(paths.build, "census.json"), "utf8"),
  ) as { files: CensusFile[] };
  const files = census.files.filter(
    (f) => f.category === "spell" && f.spell?.cls === "procedural",
  );
  const ops: Record<string, number> = {};
  const unresolved: Record<string, number> = {};
  const warnings: Record<string, number> = {};
  const rows: Record<string, unknown>[] = [];
  let exportErrors = 0;
  let schemaInvalid = 0;
  let finished = 0;
  let ended = 0;
  let finishedOrEnded = 0;
  const neither = new Set<string>();
  let runs = 0;
  let programBytes = 0;
  let programGz = 0;
  for (const f of files) {
    const gfx = path.basename(f.path, ".swf");
    let program: EffectProgram;
    try {
      const r = exportProgram(
        gfx,
        fs.readFileSync(path.join(paths.rc, f.path)),
      );
      program = r.program;
      for (const [k, v] of Object.entries(r.stats.ops))
        ops[k] = (ops[k] ?? 0) + v;
    } catch (e) {
      exportErrors += 1;
      rows.push({ gfx, error: String(e) });
      continue;
    }
    const errs = schemaErrors(program);
    if (errs.length) {
      schemaInvalid += 1;
      rows.push({ gfx, schema: errs.slice(0, 5) });
    }
    const json = JSON.stringify(program);
    programBytes += json.length;
    programGz += gzipSync(json).length;
    const scs: Scenario[] = [7, 8, 9].flatMap((seed) =>
      [0, 90, 180, 270].map((angle) =>
        defaultScenario(gfx, program, seed, angle),
      ),
    );
    for (const sc of scs) {
      runs += 1;
      const t0 = performance.now();
      const t = runTrace(program, sc, MAX_STEPS);
      const ms = performance.now() - t0;
      const timeout = t.steps.some((s) =>
        s.ev?.some((e) => e.type === "timeout"),
      );
      if (t.doneAt !== null && !timeout) finished += 1;
      if (t.endAt.length) ended += 1;
      if ((t.doneAt !== null && !timeout) || t.endAt.length)
        finishedOrEnded += 1;
      else neither.add(`${gfx}/${sc.inputs.displayType}`);
      for (const [k, v] of Object.entries(t.vm.diag.unresolved))
        unresolved[k] = (unresolved[k] ?? 0) + v;
      for (const [k, v] of Object.entries(t.vm.diag.warnings))
        warnings[k] = (warnings[k] ?? 0) + v;
      rows.push({
        gfx,
        dt: sc.inputs.displayType,
        steps: t.steps.length,
        doneAt: timeout ? null : t.doneAt,
        endAt: t.endAt[0] ?? null,
        maxClips: t.maxClips,
        ms: +ms.toFixed(1),
        msPerStep: +(ms / t.steps.length).toFixed(4),
        unresolved: t.vm.diag.unresolved,
        warnings: t.vm.diag.warnings,
      });
    }
  }
  const res = {
    files: files.length,
    exportErrors,
    schemaInvalid,
    runs,
    finishedOrRemoved: finished,
    withEnd: ended,
    finishedOrEnded,
    neither: [...neither],
    opcodes: ops,
    programBytes,
    programGzipBytes: programGz,
    unresolved,
    warnings,
    rows,
  };
  fs.mkdirSync(OUT_DIR, { recursive: true });
  writeJson(path.join(OUT_DIR, "coverage.json"), res);
  console.log(
    `coverage: ${files.length} ficheros, ${exportErrors} errores de exportación, ${schemaInvalid} fuera de esquema, ${runs} ejecuciones, ` +
      `${finished} acaban (remove) antes de ${MAX_STEPS}, ${ended} llaman a end, ${finishedOrEnded} acaban o llaman a end, ` +
      `${Object.keys(ops).length} opcodes, IR ${(programBytes / 1048576).toFixed(2)} MB (gzip ${(programGz / 1048576).toFixed(2)} MB)`,
  );
  console.log("sin resolver", JSON.stringify(unresolved));
  console.log("avisos", JSON.stringify(warnings));
  console.log("ni remove ni end", [...neither].join(" "));
}

/**
 * Escribe el IR de los 145 procedurales en `BUILD/review/spells/programs/<gfx>.program.json` más un
 * `index.json` con la lista. Es la entrada de los tests RC de `packages/effects-vm`, que no puede
 * importar `tools/pipeline` (T3 lo sustituirá por `OUT/spells/<gfx>/program.json`).
 */
function programs(): void {
  const census = JSON.parse(
    fs.readFileSync(path.join(paths.build, "census.json"), "utf8"),
  ) as { files: CensusFile[] };
  const files = census.files.filter(
    (f) => f.category === "spell" && f.spell?.cls === "procedural",
  );
  const dir = path.join(paths.build, "review", "spells", "programs");
  fs.mkdirSync(dir, { recursive: true });
  const list: string[] = [];
  for (const f of files) {
    const gfx = path.basename(f.path, ".swf");
    const program = exportProgram(
      gfx,
      fs.readFileSync(path.join(paths.rc, f.path)),
    ).program;
    writeJson(path.join(dir, `${gfx}.program.json`), program);
    list.push(gfx);
  }
  list.sort((a, b) => Number(a) - Number(b));
  writeJson(path.join(dir, "index.json"), list);
  console.log(`programs: ${list.length} en ${dir}`);
}

const cmd = process.argv[2] ?? "all";
if (cmd === "traces" || cmd === "all") traces();
if (cmd === "perf" || cmd === "all") perf();
if (cmd === "coverage" || cmd === "all") coverage();
if (cmd === "programs") programs();

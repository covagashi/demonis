/**
 * Trazas para la revisión visual de los efectos con programa (sprint 09 T5). La etapa
 * `pnpm pipeline spells-review` escribe la selección y lanza este script con
 * `node --import tsx` (el pipeline no puede importar `packages/*` ni al revés): ejecuta cada
 * `program.json` con la máquina de `src/` y la lógica mínima por displayType de `scenarios.ts`, y
 * escribe `<gfx>.trace.json` con los pasos elegidos para la tira.
 *
 *   node --import tsx packages/effects-vm/test/support/review-traces.ts <selección.json> <dir>
 */
import fs from "node:fs";
import path from "node:path";

import type { EffectInputs, EffectProgram } from "../../src/index";
import { runTrace, type TraceStep } from "./scenarios";

export interface ReviewTraceRequest {
  gfx: string;
  /** ruta del `program.json` */
  program: string;
  inputs: EffectInputs;
  /** destino relativo al lanzador (px), para displayType 20/21, 30/31 y 40/41 */
  target?: { x: number; y: number };
  /** pasos de la tira (16 si no se dice) */
  picks?: number;
}

export interface ReviewTrace {
  gfx: string;
  inputs: EffectInputs;
  target: { x: number; y: number } | null;
  /** pasos ejecutados */
  steps: number;
  doneAt: number | null;
  endAt: number[];
  /** pasos con eventos, en orden */
  events: { s: number; ev: NonNullable<TraceStep["ev"]> }[];
  maxClips: number;
  /** pasos elegidos para la tira */
  picked: TraceStep[];
  warnings: Record<string, number>;
  unresolved: Record<string, number>;
}

/** `n` pasos repartidos entre el primero con hojas y el último, más los de `end`. */
export function pickSteps(
  steps: TraceStep[],
  endAt: number[],
  n: number,
): number[] {
  const first = Math.max(
    0,
    steps.findIndex((s) => s.c.length > 0),
  );
  const last = steps.length - 1;
  const out = new Set<number>();
  for (let i = 0; i < n; i++)
    out.add(first + Math.round((i * (last - first)) / Math.max(1, n - 1)));
  for (const e of endAt) out.add(e);
  return [...out].filter((s) => s >= 0 && s <= last).sort((a, b) => a - b);
}

export function reviewTrace(req: ReviewTraceRequest): ReviewTrace {
  const program = JSON.parse(
    fs.readFileSync(req.program, "utf8"),
  ) as EffectProgram;
  const t = runTrace(program, {
    gfx: req.gfx,
    inputs: req.inputs,
    ...(req.target ? { target: req.target } : {}),
  });
  const picks = pickSteps(t.steps, t.endAt, req.picks ?? 16);
  return {
    gfx: req.gfx,
    inputs: req.inputs,
    target: req.target ?? null,
    steps: t.steps.length,
    doneAt: t.doneAt,
    endAt: t.endAt,
    events: t.steps
      .filter((s) => s.ev !== undefined)
      .map((s) => ({ s: s.s, ev: s.ev ?? [] })),
    maxClips: t.maxClips,
    picked: picks.map((s) => t.steps[s] as TraceStep),
    warnings: { ...t.vm.diag.warnings },
    unresolved: { ...t.vm.diag.unresolved },
  };
}

function main(): void {
  const [selFile, outDir] = process.argv.slice(2);
  if (!selFile || !outDir) {
    throw new Error("uso: review-traces.ts <selección.json> <dir>");
  }
  const reqs = JSON.parse(
    fs.readFileSync(selFile, "utf8"),
  ) as ReviewTraceRequest[];
  fs.mkdirSync(outDir, { recursive: true });
  for (const r of reqs) {
    const t = reviewTrace(r);
    fs.writeFileSync(
      path.join(outDir, `${r.gfx}.trace.json`),
      `${JSON.stringify(t)}\n`,
    );
    console.log(
      `${r.gfx}: dt ${r.inputs.displayType}, ${t.steps} pasos, fin ${t.doneAt ?? "-"}, end ${t.endAt.join(",") || "-"}, máx ${t.maxClips} hojas`,
    );
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(import.meta.filename)
) {
  main();
}

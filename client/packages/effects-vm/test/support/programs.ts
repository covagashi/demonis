import type { EffectProgram, Instr, SpriteIR } from "../../src/index";

/** Programa mínimo: raíz de un frame con un bloque de código en el frame 0. */
export function program(
  blocks: Instr[][],
  over: Partial<EffectProgram> = {},
): EffectProgram {
  return {
    schema: 1,
    gfx: "t",
    swfVersion: 7,
    caseInsensitive: false,
    fps: 60,
    root: {
      frames: 1,
      labels: {},
      timeline: [[{ t: "do", b: 0 }]],
    },
    sprites: {},
    leaves: {},
    exports: {},
    blocks,
    functions: [],
    ...over,
  };
}

/** Raíz de `n` frames: el frame `f` coloca una hoja distinta (`10 + f`) y el 0 ejecuta el bloque 0. */
export function framesRoot(n: number): SpriteIR {
  const timeline: SpriteIR["timeline"] = [];
  for (let f = 0; f < n; f++) {
    const ops: SpriteIR["timeline"][number] = [];
    if (f > 0) ops.push({ t: "remove", d: 16385 });
    ops.push({ t: "place", d: 16385, c: 10 + f, pid: f + 1 });
    if (f === 0) ops.push({ t: "do", b: 0 });
    timeline.push(ops);
  }
  return { frames: n, labels: {}, timeline };
}

export function leavesFor(n: number): EffectProgram["leaves"] {
  const leaves: EffectProgram["leaves"] = {};
  for (let f = 0; f < n; f++)
    leaves[String(10 + f)] = { kind: "shape", bounds: [0, 1, 0, 1] };
  return leaves;
}

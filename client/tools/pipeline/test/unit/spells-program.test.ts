import { describe, expect, it } from "vitest";

import type { EffectProgram, FrameOp, Instr } from "../../src/spells/ir";
import {
  attachTargets,
  missingAttachTargets,
  programPieces,
  reachFromExports,
  trimProgram,
} from "../../src/spells/program-analysis";

const sprite = (...frames: FrameOp[][]) => ({
  frames: frames.length,
  labels: {},
  timeline: frames,
});

/** Programa mínimo: raíz -> sprite 10 (con morph 3 y código) y sprite 11 (sin usar) con otro bloque. */
function sample(): EffectProgram {
  const blocks: Instr[][] = [
    // 0: código del sprite 11 (inalcanzable)
    [{ op: "Push", a: ["x", 1] }, { op: "SetVariable" }],
    // 1: attachMovie("feu" + n, "f", 5) en el sprite 10
    [
      { op: "Push", a: [5, "f", "feu"] },
      { op: "Push", a: ["n"] },
      { op: "GetVariable" },
      { op: "Add2" },
      { op: "Push", a: [3, "this"] },
      { op: "GetVariable" },
      { op: "Push", a: ["attachMovie"] },
      { op: "CallMethod" },
      { op: "DefineFunction", fn: 0 },
    ],
    // 2: cuerpo de la función 0
    [{ op: "Push", a: ["y", 2] }, { op: "SetVariable" }],
  ];
  return {
    schema: 1,
    gfx: "t",
    swfVersion: 7,
    caseInsensitive: false,
    fps: 60,
    root: sprite([{ t: "place", d: 1, c: 10, pid: 1 }]),
    sprites: {
      "10": sprite(
        [
          { t: "place", d: 1, c: 3, pid: 1, ratio: 5 },
          { t: "do", b: 1 },
        ],
        [{ t: "modify", d: 1, ratio: 9 }],
        [{ t: "remove", d: 1 }],
      ),
      "11": sprite([
        { t: "do", b: 0 },
        { t: "place", d: 1, c: 4, pid: 1 },
      ]),
      "12": sprite([{ t: "place", d: 1, c: 4, pid: 1 }]),
    },
    leaves: {
      "3": { kind: "morph", bounds: [0, 0, 0, 0] },
      "4": { kind: "shape", bounds: [0, 1, 0, 1] },
    },
    exports: { feu1: 12, feu2: 12, otro: 11 },
    blocks,
    functions: [{ name: "", params: [], regs: 4, flags: 0, body: 2 }],
  };
}

describe("spells program analysis", () => {
  it("lists the morph ratios placed or modified and the shapes reached", () => {
    const p = sample();
    const pieces = programPieces(p).map((x) => x.piece);
    // forma 4 (sprites 12 y 11 por export), morph 3 en los ratios 5 y 9
    expect(pieces).toEqual(["3r5", "3r9", "4"]);
  });

  it("resolves a literal prefix of a computed attachMovie name", () => {
    const p = sample();
    expect(attachTargets(p)).toEqual([{ block: 1, name: "feu", prefix: true }]);
    expect(missingAttachTargets(p)).toEqual([]);
    delete p.exports.feu1;
    delete p.exports.feu2;
    expect(missingAttachTargets(p)).toEqual(["feu"]);
  });

  it("trims to the reachable subtree and renumbers blocks and functions", () => {
    const p = sample();
    expect(reachFromExports(p).sprites.size).toBe(3);
    const t = trimProgram(p, [10], true);
    // 10 y los exports que el código nombra con el prefijo "feu" (12); 11 queda fuera
    expect(Object.keys(t.sprites)).toEqual(["10", "12"]);
    expect(Object.keys(t.exports)).toEqual(["feu1", "feu2"]);
    expect(Object.keys(t.leaves)).toEqual(["3", "4"]);
    // el bloque 0 (del sprite 11) desaparece: 1 -> 0 y 2 -> 1
    expect(t.blocks).toHaveLength(2);
    expect(t.functions[0]?.body).toBe(1);
    const ten = t.sprites["10"]?.timeline[0] ?? [];
    expect(ten).toContainEqual({ t: "do", b: 0 });
    expect(p.blocks).toHaveLength(3);
  });
});

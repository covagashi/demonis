import { describe, expect, it } from "vitest";

import {
  createEffect,
  type EffectProgram,
  type Instr,
  mulberry32,
} from "../src/index";
import { framesRoot, leavesFor, program } from "./support/programs";

/** Lee variables de la raíz justo después del primer frame (gancho `onInit`). */
function peek(
  p: EffectProgram,
  names: string[],
  seed = 1,
): {
  values: Record<string, unknown>;
  effect: ReturnType<typeof createEffect>;
} {
  const effect = createEffect(p, { level: 1, angle: 0, displayType: 11, seed });
  const values: Record<string, unknown> = {};
  effect.setOnInit((api) => {
    for (const n of names) values[n] = api.getProp("", n);
  });
  effect.step();
  return { values, effect };
}

describe("AVM1 semantics", () => {
  it("Add2 concatenates when one side is a string", () => {
    const p = program([
      [
        { op: "Push", a: ["strNum", 1, "2"] },
        { op: "Add2" },
        { op: "SetVariable" },
        { op: "Push", a: ["numStr", "a", 1] },
        { op: "Add2" },
        { op: "SetVariable" },
        { op: "Push", a: ["numNum", 1, 2] },
        { op: "Add2" },
        { op: "SetVariable" },
        { op: "Push", a: ["undefStr", { undef: true }, "x"] },
        { op: "Add2" },
        { op: "SetVariable" },
      ],
    ]);
    const { values } = peek(p, ["strNum", "numStr", "numNum", "undefStr"]);
    expect(values).toEqual({
      strNum: "12",
      numStr: "a1",
      numNum: 3,
      undefStr: "undefinedx",
    });
  });

  it("GotoFrame2 with play flag", () => {
    const frames = (play: boolean) =>
      program(
        [
          [
            { op: "Push", a: [2] },
            { op: "GotoFrame2", play, bias: 0 },
          ],
        ],
        {
          root: framesRoot(4),
          leaves: leavesFor(4),
        },
      );
    const pieces = (play: boolean, steps: number): string[] => {
      const e = createEffect(frames(play), {
        level: 1,
        angle: 0,
        displayType: 11,
        seed: 1,
      });
      const out: string[] = [];
      for (let s = 0; s < steps; s++) {
        const r = e.step();
        out.push(r.clips.map((c) => c.piece).join(","));
      }
      return out;
    };
    // frame número 2 (índice 1, hoja "11"): con stop se queda, con play avanza
    expect(pieces(false, 3)).toEqual(["11", "11", "11"]);
    expect(pieces(true, 3)).toEqual(["11", "12", "13"]);
  });

  it("SWF 6 identifiers are case insensitive", () => {
    const code: Instr[] = [
      { op: "Push", a: ["Foo", 5] },
      { op: "SetVariable" },
      { op: "Push", a: ["r1", "fOO"] },
      { op: "GetVariable" },
      { op: "SetVariable" },
      { op: "Push", a: ["r2", 2.7, 1, "MAth"] },
      { op: "GetVariable" },
      { op: "Push", a: ["FLOOR"] },
      { op: "CallMethod" },
      { op: "SetVariable" },
    ];
    const six = peek(
      program([[...code]], { swfVersion: 6, caseInsensitive: true }),
      ["r1", "R1", "r2"],
    );
    expect(six.values).toEqual({ r1: 5, R1: 5, r2: 2 });
    // SWF 7 distingue mayúsculas: `MAth.FLOOR` no existe y da undefined, como Flash Player
    const seven = peek(program([[...code]]), ["r1", "r2"]);
    expect(seven.values).toEqual({ r1: undefined, r2: undefined });
    expect(seven.effect.diag.unresolved).toEqual({ "undefined.FLOOR": 1 });
  });

  it("functions run on the clip that defined them from SWF 6 on", () => {
    // k = this.attachMovie("kid", "k", 1); k.f = function () { who = getProperty("", _name); }; k.f();
    const code: Instr[] = [
      { op: "Push", a: [1, "k", "kid", 3, "this"] },
      { op: "GetVariable" },
      { op: "Push", a: ["attachMovie"] },
      { op: "CallMethod" },
      { op: "Push", a: ["f"] },
      { op: "DefineFunction", fn: 0 },
      { op: "SetMember" },
      { op: "Push", a: [0, "k"] },
      { op: "GetVariable" },
      { op: "Push", a: ["f"] },
      { op: "CallMethod" },
      { op: "Pop" },
    ];
    const body: Instr[] = [
      { op: "Push", a: ["who", "", 13] },
      { op: "GetProperty" },
      { op: "SetVariable" },
    ];
    const over = (swfVersion: number): Partial<EffectProgram> => ({
      swfVersion,
      sprites: { "5": { frames: 1, labels: {}, timeline: [[]] } },
      exports: { kid: 5 },
      functions: [{ name: "", params: [], regs: 4, flags: 0, body: 1 }],
    });
    // SWF 6 o superior: el destino es el clip donde se definió la función (`mc`), no `this`
    expect(peek(program([code, body], over(7)), ["who"]).values).toEqual({
      who: "mc",
    });
    // SWF 5: el destino es `this` (el clip sobre el que se llama)
    expect(peek(program([code, body], over(5)), ["who"]).values).toEqual({
      who: "k",
    });
  });

  it("random is deterministic for a seed", () => {
    const rnd = (name: string) => [
      { op: "Push" as const, a: [name, 1000] },
      { op: "RandomNumber" as const },
      { op: "SetVariable" as const },
    ];
    const code = [
      ...rnd("a"),
      ...rnd("b"),
      ...rnd("c"),
      { op: "Push" as const, a: ["m", 0, "Math"] },
      { op: "GetVariable" as const },
      { op: "Push" as const, a: ["random"] },
      { op: "CallMethod" as const },
      { op: "SetVariable" as const },
    ];
    const names = ["a", "b", "c", "m"];
    const first = peek(program([code]), names, 7).values;
    const again = peek(program([code]), names, 7).values;
    const other = peek(program([code]), names, 8).values;
    expect(again).toEqual(first);
    expect(other).not.toEqual(first);
    for (const n of ["a", "b", "c"]) {
      const v = first[n] as number;
      expect(Number.isInteger(v) && v >= 0 && v < 1000).toBe(true);
    }
    expect(first.m as number).toBeGreaterThanOrEqual(0);
    expect(first.m as number).toBeLessThan(1);
    // el generador es mulberry32 sembrado: los valores salen en este orden
    const g = mulberry32(7);
    expect(first.a).toBe(Math.floor(g() * 1000));
    expect(first.b).toBe(Math.floor(g() * 1000));
    expect(first.c).toBe(Math.floor(g() * 1000));
    expect(first.m).toBe(g());
  });
});

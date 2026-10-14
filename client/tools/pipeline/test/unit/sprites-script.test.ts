import { describe, expect, it } from "vitest";

import { decodeOps, linearCalls, runScript } from "../../src/sprites/script";

/** Scripts de frame reales de `clips/sprites/10.swf` (frame 0 de los sprites 214, 324 y 414). */
const hex = (s: string): Uint8Array => Uint8Array.from(Buffer.from(s, "hex"));
const LAST_ANIM = hex(
  "960900005f706172656e74001c960f00006c617374416e696d6174696f6e004e8701000096080000616e696d313800669d02000500990200380096110000616e696d3138456e64000074686973001c960a00070200000000474143001c960b0000" +
    "6170706c79416e696d0052179902000f008c070073746174696300990200000000",
);
const RANDOM_SOUND = hex(
  "960500070300000030960900060000000000000000499d02001000960800006472696e6b31009902000f00960c00006472696e6b5f6275727000960b00070100000000534f4d41001c960b0000706c6179536f756e6400521700",
);
const RANDOM_GOTO = hex("9605000704000000309605000702000000479f01000000");

const labels = new Map([["static", 6]]);

describe("sprite frame scripts", () => {
  it("explores both branches of a lastAnimation test", () => {
    const r = runScript(LAST_ANIM, { parentIsExport: true, labels });
    expect(r.paths.length).toBe(2);
    const anim = r.paths.find((p) => p.effects.some((e) => e.k === "anim"));
    const jump = r.paths.find((p) => p.effects.some((e) => e.k === "goto"));
    expect(anim?.cond).toEqual([{ k: "lastAnim", eq: "anim18" }]);
    expect(anim?.effects[0]).toMatchObject({ k: "anim", name: "anim18end" });
    expect(jump?.cond).toEqual([{ k: "lastAnim", eq: "anim18", not: true }]);
    expect(jump?.effects[0]).toMatchObject({
      k: "goto",
      frame: 6,
      label: "static",
      play: false,
    });
    expect(r.reasons.size).toBe(0);
  });

  it("resolves lastAnimation to undefined when the parent is not the export", () => {
    const r = runScript(LAST_ANIM, { parentIsExport: false, labels });
    // `undefined === "anim18"` es falso: solo queda el camino del goto, sin condición
    expect(r.paths.length).toBe(1);
    expect(r.paths[0]?.cond).toEqual([]);
    expect(r.paths[0]?.effects[0]).toMatchObject({ k: "goto", frame: 6 });
  });

  it("keeps a random sound as two conditioned paths", () => {
    const r = runScript(RANDOM_SOUND, { parentIsExport: true, labels });
    expect(r.paths.length).toBe(2);
    const sounds = r.paths.map((p) => ({
      id: (p.effects[0] as { id: string }).id,
      cond: p.cond,
    }));
    expect(sounds).toContainEqual({
      id: "drink_burp",
      cond: [{ k: "random", draw: 0, n: 3, op: "==", v: 0 }],
    });
    expect(sounds).toContainEqual({
      id: "drink1",
      cond: [{ k: "random", draw: 0, n: 3, op: "==", v: 0, not: true }],
    });
  });

  it("reads gotoAndStop(random(n) + k) as a spanning goto", () => {
    const r = runScript(RANDOM_GOTO, { parentIsExport: true, labels });
    expect(r.paths.length).toBe(1);
    expect(r.paths[0]?.effects[0]).toMatchObject({
      k: "goto",
      frame: 1,
      span: 4,
      draw: 0,
      play: false,
    });
  });

  it("linear call scan agrees with the census evaluator on call keys", () => {
    const calls = linearCalls(decodeOps(RANDOM_SOUND));
    expect(calls.map((c) => c.key)).toEqual(["SOMA.playSound"]);
    const anim = linearCalls(decodeOps(LAST_ANIM));
    expect(anim.map((c) => c.key)).toEqual(["GAC.applyAnim", "GoToLabel"]);
  });
});

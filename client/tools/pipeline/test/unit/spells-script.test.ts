import { describe, expect, it } from "vitest";

import {
  decodeOps,
  findAnchors,
  poolsFor,
  runScript,
} from "../../src/sprites/script";

/** Scripts de frame reales de `clips/spells/1009.swf` (sprite 21) y `807.swf` (sprite 5). */
const hex = (s: string): Uint8Array => Uint8Array.from(Buffer.from(s, "hex"));
const ANCHOR = hex(
  "8818000500005f706172656e740063656c6c46726f6d0078007900960d00080006000000000000000008011c96020008024e96020008034e239609000800070100000008011c96020008024e96020008044e2300",
);
const END = hex("960f000600000000000000000074686973001c96050000656e6400521700");
const REMOVE = hex(
  "961200060000000000000000005f706172656e74001c9611000072656d6f76654d6f766965436c697000521700",
);
const MEMBER_ANCHOR_AND_END = hex(
  "881f0007007468697300656e6400005f706172656e740063656c6c546f0078007900960b0006000000000000000008001c96020008015217960d00080206000000000000000008031c96020008044e96020008054e239609000802070100000008031c96020008044e96020008064e2300",
);

const labels = new Map<string, number>();
const spell = { parentIsExport: false, labels, spell: true };

describe("spell frame scripts", () => {
  it("recognizes the cellFrom anchor in both axes", () => {
    const ops = decodeOps(ANCHOR);
    const found = findAnchors(ops, poolsFor(ops));
    expect(found.map((a) => [a.param, a.axis])).toEqual([
      ["cellFrom", "x"],
      ["cellFrom", "y"],
    ]);
  });

  it("does not mark an anchor script as script, unlike a plain sprite", () => {
    expect(runScript(ANCHOR, spell).reasons.size).toBe(0);
    expect(
      runScript(ANCHOR, { ...spell, spell: false }).reasons.has("script"),
    ).toBe(true);
  });

  it("reads this.end() as an end event only for spells", () => {
    const r = runScript(END, spell);
    expect(r.paths).toHaveLength(1);
    expect(r.paths[0]?.effects).toEqual([
      { k: "end", off: expect.any(Number) },
    ]);
    const plain = runScript(END, { ...spell, spell: false });
    expect(plain.paths[0]?.effects).toEqual([]);
  });

  it("reads _parent.removeMovieClip() as a remove with one hop", () => {
    const r = runScript(REMOVE, spell);
    expect(r.paths[0]?.effects).toEqual([
      { k: "remove", up: 1, off: expect.any(Number) },
    ]);
  });

  it("recognizes the this._x = this._parent.cellTo.x form next to an end call", () => {
    const ops = decodeOps(MEMBER_ANCHOR_AND_END);
    const found = findAnchors(ops, poolsFor(ops));
    expect(found.map((a) => `${a.param}.${a.axis}`)).toEqual([
      "cellTo.x",
      "cellTo.y",
    ]);
    const r = runScript(MEMBER_ANCHOR_AND_END, spell);
    expect(r.paths[0]?.effects.map((e) => e.k)).toEqual(["end"]);
    expect(r.reasons.size).toBe(0);
  });
});

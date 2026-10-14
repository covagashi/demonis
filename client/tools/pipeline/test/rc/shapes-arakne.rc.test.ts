import path from "node:path";

import { describe, expect, it } from "vitest";

import { exportSymbols } from "../../src/vector/arakne";
import { base, requireRc } from "./helpers";

const gfx = (f: string): string => path.join(base.rc, "clips", "gfx", f);

describe("arakne batches", () => {
  it("exports g1 symbol 510 with 3 variants", async () => {
    requireRc();
    const m = await exportSymbols(gfx("g1.swf"), ["510"]);
    expect(m.get("510")?.length).toBe(3);
    for (const svg of m.get("510") ?? []) expect(svg).toContain("<svg");
  }, 120000);

  it("exports 10.swf staticR full animation as 21 svgs", async () => {
    requireRc();
    const m = await exportSymbols(
      path.join(base.rc, "clips", "sprites", "10.swf"),
      ["staticR"],
      { fullAnimation: true },
    );
    // los frames 9-21 son "muertos" (sprint 08); aquí solo se comprueba la CLI
    expect(m.get("staticR")?.length).toBe(21);
  }, 120000);

  it("exports g1 symbol 3 with 15 slope frames", async () => {
    requireRc();
    const first = await exportSymbols(gfx("g1.swf"), ["3"]);
    expect(first.get("3")?.length).toBe(15);
  }, 120000);
});

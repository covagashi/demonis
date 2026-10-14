import fs from "node:fs";
import path from "node:path";

import { beforeAll, describe, expect, it } from "vitest";

import type { Census } from "../../src/census/types";
import {
  type AccessoriesResult,
  exportAccessories,
} from "../../src/sprites/accessories";
import { readSpriteMetaFile } from "../../src/sprites/packed";
import {
  validateAccessoryMeta,
  validateSpriteMeta,
} from "../../src/sprites/schema";
import type { AccessoryMeta } from "../../src/sprites/types";
import { base, readJson, requireRc, tmpPaths } from "./helpers";

const paths = tmpPaths("accessories");
let result: AccessoriesResult;

const meta = (symbol: string): AccessoryMeta =>
  readJson<AccessoryMeta>(
    path.join(paths.out, "accessories", symbol, "meta.json"),
  );

beforeAll(async () => {
  requireRc();
  fs.mkdirSync(paths.build, { recursive: true });
  fs.copyFileSync(
    path.join(base.build, "census.json"),
    path.join(paths.build, "census.json"),
  );
  // a1 (sombreros), a3 (mascotas) y a4 con su duplicado `accessories_autres`
  result = await exportAccessories(paths, {
    jobs: 2,
    only: "clips/sprites/accessories/{a1,a3,a4,accessories_autres}.swf",
  });
}, 1800000);

describe("sprites accessories", () => {
  it("accessory 16_249 has sides R L F B S", () => {
    const m = meta("16_249");
    expect(validateAccessoryMeta(m).ok).toBe(true);
    expect(Object.keys(m.sides).sort()).toEqual(["B", "F", "L", "R", "S"]);
    expect(m).toMatchObject({
      symbol: "16_249",
      type: 16,
      gfx: 249,
      inChain: true,
      source: "a1.swf",
    });
    // el frame 0 lleva la etiqueta R: `default` es esa textura
    expect(m.default.tex).toBe("R");
    for (const s of Object.values(m.sides)) {
      expect(s.tex.length).toBeGreaterThan(0);
      expect(s.origin.length).toBe(2);
    }
    expect(m.atlases).toEqual(["atlas-0.json"]);
  });

  it("accessory 18_61 has walking sides WL WR WS WF WB", () => {
    const m = meta("18_61");
    expect(validateAccessoryMeta(m).ok).toBe(true);
    for (const w of ["WL", "WR", "WS", "WF", "WB"]) {
      expect(m.sides[w]).toBeDefined();
    }
    // y también las estáticas (mascotas: L, R, S, F, B, WL, WR, WS, WF, WB)
    for (const w of ["L", "R", "S", "F", "B"]) expect(m.sides[w]).toBeDefined();
    expect(m.source).toBe("a3.swf");
  });

  it("duplicates resolve to first in a1..a8 and warn when content differs", () => {
    // 655 símbolos de a4 están también en accessories_autres (fuera de la cadena)
    expect(result.errors).toEqual([]);
    expect(result.duplicates).toBeGreaterThan(600);
    const m = meta("82_54");
    expect(m.source).toBe("a4.swf");
    expect(m.inChain).toBe(true);
    // ningún símbolo de la cadena sale de un fichero de fuera de ella
    const dir = path.join(paths.out, "accessories");
    for (const s of fs.readdirSync(dir)) {
      const x = meta(s);
      if (x.source === "accessories_autres.swf") expect(x.inChain).toBe(false);
    }
    // cada aviso dice quién gana y de dónde viene el distinto
    for (const w of result.warnings) {
      expect(w.code).toBe("duplicateAccessory");
      expect(w.file).toContain("accessories_autres.swf");
      expect(w.detail).toContain("gana clips/sprites/accessories/a4.swf");
    }
    // `accessories_autres` solo aporta los símbolos que no están en la cadena
    expect(result.outOfChain).toBeLessThanOrEqual(2);
  });

  it("86 riders exported in parts mode", async () => {
    // la etapa `sprites` ya escribió los jinetes en assets-out (`pnpm pipeline sprites`)
    const dir = path.join(base.out, "riders");
    if (!fs.existsSync(dir)) {
      throw new Error(
        "falta assets-out/riders: ejecuta `pnpm pipeline sprites`",
      );
    }
    const census = readJson<Census>(path.join(base.build, "census.json"));
    const riders = census.files.filter(
      (f) => f.category === "rider" && !f.excluded,
    );
    expect(riders.length).toBe(86);
    for (const f of riders) {
      await new Promise((r) => setImmediate(r));
      const id = path.basename(f.path, ".swf");
      const m = readSpriteMetaFile(path.join(dir, id));
      expect(m.mode).toBe("parts");
      expect(m.kind).toBe("rider");
      expect(m.gfxId).toBe(Number(id));
      expect(validateSpriteMeta(m).ok).toBe(true);
    }
  });
});

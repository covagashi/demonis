import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { bitmapPieceTexture } from "../../src/sprites/bitmap-pieces";
import { exportPieceTextures } from "../../src/sprites/pieces";
import { parseSwf } from "../../src/swf/parse";
import { sha1File } from "../../src/util/hash";
import { base, requireRc } from "./helpers";

describe("sprites bitmap pieces", () => {
  it("a bitmap-only piece that arakne leaves empty comes from the bitmap", async () => {
    requireRc();
    // 2667.swf, staticR: la sombra (c63) y el cuerpo (c65, relleno de bitmap de 82x100 px de Flash)
    const swfPath = path.join(base.rc, "clips", "sprites", "2667.swf");
    const sw = parseSwf(fs.readFileSync(swfPath), { wantActions: false });
    const cache = fs.mkdtempSync(path.join(os.tmpdir(), "dc-bmp-"));
    const [arakne] = await exportPieceTextures(
      swfPath,
      await sha1File(swfPath),
      [{ tex: "p65", charId: 65, mask: false }],
      cache,
    );
    // arakne 0.5.3 no pinta este relleno: es el hueco que cubre bitmapPieceTexture
    expect(arakne?.empty).toBe(true);
    const t = await bitmapPieceTexture(sw, 65);
    expect(t).not.toBeNull();
    if (!t) return;
    // forma de -820..820 x -1000..1000 twips: 82x100 px de Flash, 164x200 a escala 2
    expect(Math.abs(t.width - 164)).toBeLessThanOrEqual(2);
    expect(Math.abs(t.height - 200)).toBeLessThanOrEqual(2);
    expect(t.origin[0]).toBeCloseTo(41, 0);
    expect(t.origin[1]).toBeCloseTo(50, 0);
    const st = await sharp(t.png).stats();
    expect(st.channels[3]?.max).toBe(255);
    // lo que no es una forma rellena solo de bitmap devuelve null (c61 es un sprite)
    expect(await bitmapPieceTexture(sw, 61)).toBeNull();
  }, 300000);
});

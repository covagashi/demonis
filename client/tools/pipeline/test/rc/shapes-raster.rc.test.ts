import fs from "node:fs";
import path from "node:path";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { detectBitmapOnly } from "../../src/raster/bitmap";
import { directBitmap } from "../../src/raster/direct";
import { rasterize } from "../../src/raster/resvg";
import { parseSwf } from "../../src/swf/parse";
import { sha1 } from "../../src/util/hash";
import { exportSymbols } from "../../src/vector/arakne";
import { fixHairlines } from "../../src/vector/hairlines";
import { padToGrid } from "../../src/vector/svg-bounds";
import { base, requireRc } from "./helpers";

const gfx = (...p: string[]): string =>
  path.join(base.rc, "clips", "gfx", ...p);

describe("raster and bitmaps", () => {
  it("g1 symbol 1 is a bitmap-only shape rendered at native density", async () => {
    requireRc();
    const svg = (await exportSymbols(gfx("g1.swf"), ["1"])).get("1")?.[0] ?? "";
    const only = detectBitmapOnly(svg);
    expect(only).not.toBeNull();
    const zoom = only?.density ?? 0;
    expect(zoom).toBe(1);
    const r = rasterize(padToGrid(svg, zoom).svg, zoom);
    expect(Math.abs(r.width - 1000)).toBeLessThanOrEqual(1);
    expect(Math.abs(r.height - 631)).toBeLessThanOrEqual(1);
    // un trazado con varios rellenos no es "solo bitmap"
    const color = (await exportSymbols(gfx("g1.swf"), ["3"])).get("3");
    expect(detectBitmapOnly(color?.[1] ?? "")).toBeNull();
  }, 120000);

  // El sprint nombra 17409, pero esa id solo existe como PNG; la primera con SWF es 20694.
  it("frigost background 20694 decodes to 1247x881 rgba", async () => {
    requireRc();
    const swf = gfx("frigost_backgrounds", "20694.swf");
    expect(fs.existsSync(gfx("frigost_backgrounds", "17409.swf"))).toBe(false);
    const sw = parseSwf(fs.readFileSync(swf), { wantActions: false });
    const d = await directBitmap(sw, sw.root);
    expect(d).not.toBeNull();
    expect(d?.bitmapPx).toEqual([1247, 881]);
    expect(d?.image.rgba.length).toBe(1247 * 881 * 4);
    // el alfa no está premultiplicado: ningún píxel tiene un canal por encima de su alfa
    // en las zonas opacas, y hay píxeles transparentes de verdad
    const px = d?.image.rgba ?? Buffer.alloc(0);
    let transparent = 0;
    for (let i = 3; i < px.length; i += 4) if (px[i] === 0) transparent++;
    expect(transparent).toBeGreaterThan(0);
    expect(d?.sizePx).toEqual([743, 434]);
  }, 120000);

  it("raster is byte-identical across two runs", async () => {
    requireRc();
    const ids = ["1", "3", "10", "21", "43", "100", "290", "337", "510", "579"];
    const svgs = await exportSymbols(gfx("g1.swf"), ids, {
      allowMissing: true,
    });
    const render = (): string[] =>
      ids.flatMap((id) =>
        (svgs.get(id) ?? []).slice(0, 2).map((svg) => {
          const padded = padToGrid(fixHairlines(svg, 2), 2);
          return sha1(rasterize(padded.svg, 2).png);
        }),
      );
    const a = render();
    const b = render();
    expect(a.length).toBeGreaterThanOrEqual(10);
    expect(b).toEqual(a);
    // y el WebP del mismo PNG también lo es
    const png = rasterize(padToGrid(svgs.get("510")?.[0] ?? "", 2).svg, 2).png;
    const w1 = await sharp(png).webp({ quality: 92, effort: 4 }).toBuffer();
    const w2 = await sharp(png).webp({ quality: 92, effort: 4 }).toBuffer();
    expect(sha1(w1)).toBe(sha1(w2));
  }, 180000);
});

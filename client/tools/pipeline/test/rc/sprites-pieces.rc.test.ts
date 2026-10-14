import fs from "node:fs";
import path from "node:path";

import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";

import { buildFileModel } from "../../src/sprites/build";
import {
  buildTrack,
  newPartsCtx,
  type PartsCtx,
} from "../../src/sprites/parts";
import {
  exportPieceTextures,
  type PieceTexture,
} from "../../src/sprites/pieces";
import { parseSwf } from "../../src/swf/parse";
import { sha1, sha1File } from "../../src/util/hash";
import { base, requireRc, tmpPaths } from "./helpers";

const FILE = "clips/sprites/10.swf";
let ctx: PartsCtx;
let textures: PieceTexture[];
let swfPath: string;
let swfSha1: string;
const cacheA = tmpPaths("pieces-a").cache;

beforeAll(async () => {
  requireRc();
  swfPath = path.join(base.rc, FILE);
  swfSha1 = await sha1File(swfPath);
  const sw = parseSwf(fs.readFileSync(swfPath));
  const model = buildFileModel(sw, FILE);
  ctx = newPartsCtx(FILE);
  for (const [name, a] of model.anims) buildTrack(a, ctx, name);
  for (const [, s] of model.subs) buildTrack(s, ctx, "sub");
  textures = await exportPieceTextures(
    swfPath,
    swfSha1,
    [...ctx.pieces.values()],
    cacheA,
  );
}, 600000);

describe("sprites pieces", () => {
  it("10.swf exports one texture per unique piece", () => {
    const reqs = [...ctx.pieces.values()];
    expect(reqs.length).toBeGreaterThan(30);
    const names = textures.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    // una textura por pieza más una máscara por cada pieza con zona
    const masks = reqs.filter((r) => r.mask).length;
    expect(masks).toBeGreaterThan(5);
    expect(textures.length).toBe(reqs.length + masks);
    // cada `tex` y `mask` de `parts` existe
    const have = new Set(names);
    for (const def of ctx.parts.values()) {
      if ("tex" in def) expect(have.has(def.tex)).toBe(true);
      if ("mask" in def) expect(have.has(def.mask)).toBe(true);
    }
    // solo salen vacías las dos formas sin contenido visible: #185 (forma vacía) y #578 (línea de
    // 0 px de ancho a 30 % de opacidad, que el lienzo de 0 px descarta)
    const empty = textures.filter((t) => t.empty).map((t) => t.name);
    expect(empty).toEqual(["p186", "p579"]);
  });

  it("zone masks are white with original alpha", async () => {
    const byName = new Map(textures.map((t) => [t.name, t]));
    const zoned = [...ctx.pieces.values()].filter((r) => r.mask);
    for (const r of zoned.slice(0, 8)) {
      const tex = byName.get(r.tex) as PieceTexture;
      const mask = byName.get(`${r.tex}m`) as PieceTexture;
      expect(mask.width).toBe(tex.width);
      expect(mask.origin).toEqual(tex.origin);
      const a = await sharp(tex.png).ensureAlpha().raw().toBuffer();
      const b = await sharp(mask.png).ensureAlpha().raw().toBuffer();
      expect(b.length).toBe(a.length);
      let colored = 0;
      for (let i = 0; i < a.length; i += 4) {
        expect(b[i]).toBe(255);
        expect(b[i + 1]).toBe(255);
        expect(b[i + 2]).toBe(255);
        expect(b[i + 3]).toBe(a[i + 3]);
        if (a[i] !== 255 || a[i + 1] !== 255 || a[i + 2] !== 255) colored++;
      }
      // la textura original sí tiene color (si fuera ya blanca la prueba no probaría nada)
      expect(colored).toBeGreaterThan(0);
    }
  });

  it("piece textures are byte-identical across two runs", async () => {
    const some = [...ctx.pieces.values()].slice(0, 25);
    const again = await exportPieceTextures(
      swfPath,
      swfSha1,
      some,
      tmpPaths("pieces-b").cache,
    );
    const first = new Map(textures.map((t) => [t.name, t]));
    expect(again.length).toBeGreaterThan(25);
    for (const t of again) {
      const o = first.get(t.name) as PieceTexture;
      expect(sha1(t.png)).toBe(sha1(o.png));
      expect(t.origin).toEqual(o.origin);
    }
  });
});

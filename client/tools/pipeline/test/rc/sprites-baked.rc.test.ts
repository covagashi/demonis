import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

import { describe, expect, it } from "vitest";

import { bakeAnim } from "../../src/sprites/baked";
import { processSpriteFile } from "../../src/sprites/file";
import { textureFromSvg } from "../../src/sprites/pieces";
import { validateSpriteMeta } from "../../src/sprites/schema";
import { SPRITE_META_FILE } from "../../src/sprites/types";
import { parseSwf } from "../../src/swf/parse";
import { sha1, sha1File } from "../../src/util/hash";
import { exportSymbols } from "../../src/vector/arakne";
import { base, requireRc, tmpPaths } from "./helpers";

const FILE = "clips/sprites/1001.swf";

describe("sprites baked", () => {
  it("1001.swf walkR bakes 39 frames with dedupe", async () => {
    requireRc();
    const abs = path.join(base.rc, FILE);
    const sw = parseSwf(fs.readFileSync(abs));
    const cache = tmpPaths("baked-a").cache;
    const r = await bakeAnim(abs, sw, "walkR", { cacheDir: cache, file: FILE });
    expect(r.anim.frames).toBe(39);
    expect(r.anim.bakedFrames.length).toBe(39);
    // la caminata no tiene sublíneas ni eventos: el estado repite al volver al frame 0
    expect(r.anim.loopFrom).toBe(0);
    expect(r.anim.next).toBeNull();
    expect(r.anim.loops).toEqual({});
    // frames idénticos comparten textura: cada (PNG, origen) aparece una vez
    const keys = r.textures.map(
      (t) => `${sha1(t.png)}|${t.origin[0]}|${t.origin[1]}`,
    );
    expect(new Set(keys).size).toBe(keys.length);
    expect(r.textures.length).toBeLessThan(39);
    const names = new Set(r.textures.map((t) => t.name));
    for (const f of r.anim.bakedFrames) expect(names.has(f.tex)).toBe(true);
    // sin sublíneas, cada tick es el frame de arakne (--full-animation) a la misma escala
    const cli = (
      await exportSymbols(abs, ["walkR"], { fullAnimation: true }, cache)
    ).get("walkR") as string[];
    expect(cli.length).toBe(39);
    for (const k of [0, 1, 13, 38]) {
      const t = await textureFromSvg(cli[k]);
      const mine = r.textures.find(
        (x) => x.name === (r.anim.bakedFrames[k] as { tex: string }).tex,
      );
      expect(sha1(t.png)).toBe(sha1((mine as { png: Buffer }).png));
    }
    // segunda pasada: sale de la caché y es idéntica
    const again = await bakeAnim(abs, sw, "walkR", {
      cacheDir: cache,
      file: FILE,
    });
    expect(again.anim).toEqual(r.anim);
  }, 600000);

  it("baked sprites have no parts and no zones", async () => {
    requireRc();
    const abs = path.join(base.rc, FILE);
    const p = tmpPaths("baked-b");
    const out = path.join(p.out, "sprites", "1001");
    const r = await processSpriteFile({
      rel: FILE,
      abs,
      sha1: await sha1File(abs),
      kind: "sprite",
      gfxId: 1001,
      mode: "baked",
      outDir: out,
      cacheDir: p.cache,
      bytes: fs.statSync(abs).size,
    });
    expect(r.ok).toBe(true);
    const text = zlib
      .gunzipSync(fs.readFileSync(path.join(out, SPRITE_META_FILE)))
      .toString("utf8");
    const meta = JSON.parse(text);
    expect(validateSpriteMeta(meta).ok).toBe(true);
    expect(meta.mode).toBe("baked");
    expect(meta.parts).toEqual({});
    expect(meta.subs).toEqual({});
    expect(text).not.toContain('"zone"');
    expect(text).not.toContain('"track"');
    for (const a of Object.values(meta.anims) as {
      bakedFrames: unknown[];
      frames: number;
    }[]) {
      expect(a.bakedFrames.length).toBe(a.frames);
    }
    // todas las texturas que usan los ticks existen en el atlas publicado
    const frames = new Set<string>();
    for (const a of meta.atlases as string[]) {
      const sheet = JSON.parse(fs.readFileSync(path.join(out, a), "utf8"));
      for (const n of Object.keys(sheet.frames)) frames.add(n);
    }
    for (const a of Object.values(meta.anims) as {
      bakedFrames: { tex: string }[];
    }[]) {
      for (const f of a.bakedFrames) expect(frames.has(f.tex)).toBe(true);
    }
  }, 900000);
});

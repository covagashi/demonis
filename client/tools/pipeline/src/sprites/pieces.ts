/** T4: texturas de piezas y máscaras blancas (README §7). */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

import { rasterize } from "../raster/resvg";
import {
  SCALE,
  shapesCacheTag,
  svgHasContent,
  trimPng,
} from "../shapes/common";
import { ensureDir } from "../util/fs";
import { exportSymbols } from "../vector/arakne";
import { fixHairlines } from "../vector/hairlines";
import { padToGrid, svgBounds } from "../vector/svg-bounds";
import type { Point } from "./types";

export interface PieceRequest {
  /** `p<id>` o `p<id>r<ratio>` */
  tex: string;
  charId: number;
  ratio?: number;
  /** generar también la máscara `<tex>m` */
  mask: boolean;
}

export interface PieceTexture {
  /** nombre en el atlas */
  name: string;
  png: Buffer;
  width: number;
  height: number;
  /** posición del (0,0) del carácter dentro de la textura, px de Flash */
  origin: Point;
  /** arakne no produjo nada visible: textura de 1x1 transparente */
  empty?: boolean;
}

const round3 = (v: number): number => Math.round(v * 1000) / 1000;

/** Etiqueta de formato de la caché de texturas (cambia con el código de rasterizado). */
export function piecesCacheTag(): string {
  return shapesCacheTag(["sprites/pieces.ts"]);
}

interface CachedMeta {
  w: number;
  h: number;
  ox: number;
  oy: number;
  empty: boolean;
}

/** Misma imagen con RGB = 255 y el alfa intacto. */
export async function whiteMask(png: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(png)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 255;
    data[i + 1] = 255;
    data[i + 2] = 255;
  }
  return sharp(data, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .png({ compressionLevel: 6 })
    .toBuffer();
}

const EMPTY_PNG_PROMISE = sharp({
  create: {
    width: 1,
    height: 1,
    channels: 4,
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  },
})
  .png()
  .toBuffer();

/** SVG de arakne -> textura recortada con su origen. */
export async function textureFromSvg(
  svg: string | undefined,
): Promise<Omit<PieceTexture, "name">> {
  if (svg === undefined || !svgHasContent(svg)) {
    return {
      png: await EMPTY_PNG_PROMISE,
      width: 1,
      height: 1,
      origin: [0, 0],
      empty: true,
    };
  }
  const b = svgBounds(svg);
  const padded = padToGrid(fixHairlines(svg, SCALE), SCALE);
  const r = rasterize(padded.svg, SCALE);
  const t = await trimPng(r.png);
  if (t.empty) {
    return {
      png: t.png,
      width: 1,
      height: 1,
      origin: [0, 0],
      empty: true,
    };
  }
  return {
    png: t.png,
    width: t.width,
    height: t.height,
    origin: [round3(b.originX - t.x / SCALE), round3(b.originY - t.y / SCALE)],
  };
}

/**
 * Exporta (con caché) la textura de cada pieza y, si se pide, su máscara blanca. `errors`
 * recoge el motivo por el que arakne no produjo SVG de una pieza (`tex -> motivo`).
 */
export async function exportPieceTextures(
  swfPath: string,
  swfSha1: string,
  pieces: readonly PieceRequest[],
  cacheDir: string,
  errors?: Map<string, string>,
): Promise<PieceTexture[]> {
  const dir = path.join(cacheDir, "sprites-pieces", piecesCacheTag(), swfSha1);
  const arakneCache = path.join(cacheDir, "arakne");
  const base = new Map<string, Omit<PieceTexture, "name">>();

  const todo: PieceRequest[] = [];
  for (const p of pieces) {
    const metaPath = path.join(dir, `${p.tex}.json`);
    const pngPath = path.join(dir, `${p.tex}.png`);
    if (fs.existsSync(metaPath) && fs.existsSync(pngPath)) {
      const m = JSON.parse(fs.readFileSync(metaPath, "utf8")) as CachedMeta;
      base.set(p.tex, {
        png: fs.readFileSync(pngPath),
        width: m.w,
        height: m.h,
        origin: [m.ox, m.oy],
        ...(m.empty ? { empty: true as const } : {}),
      });
    } else todo.push(p);
  }

  // arakne: un lote por conjunto de ratios (los morphs se piden con --frames ratio+1)
  const svgs = new Map<string, string | undefined>();
  const plain = todo.filter((p) => p.ratio === undefined);
  if (plain.length > 0) {
    const errs = new Map<string, string>();
    const m = await exportSymbols(
      swfPath,
      [...new Set(plain.map((p) => String(p.charId)))],
      { by: "character", allowMissing: true, errors: errs },
      arakneCache,
    );
    for (const p of plain) {
      svgs.set(p.tex, m.get(String(p.charId))?.[0]);
      const why = errs.get(String(p.charId));
      if (why !== undefined) errors?.set(p.tex, why);
    }
  }
  const byRatio = new Map<number, PieceRequest[]>();
  for (const p of todo) {
    if (p.ratio === undefined) continue;
    byRatio.set(p.ratio, [...(byRatio.get(p.ratio) ?? []), p]);
  }
  for (const [ratio, list] of [...byRatio].sort((a, b) => a[0] - b[0])) {
    const errs = new Map<string, string>();
    const m = await exportSymbols(
      swfPath,
      [...new Set(list.map((p) => String(p.charId)))],
      {
        by: "character",
        frames: [ratio + 1],
        allowMissing: true,
        errors: errs,
      },
      arakneCache,
    );
    for (const p of list) {
      svgs.set(p.tex, m.get(String(p.charId))?.[0]);
      const why = errs.get(String(p.charId));
      if (why !== undefined) errors?.set(p.tex, why);
    }
  }

  ensureDir(dir);
  for (const p of todo) {
    const t = await textureFromSvg(svgs.get(p.tex));
    base.set(p.tex, t);
    fs.writeFileSync(path.join(dir, `${p.tex}.png`), t.png);
    const meta: CachedMeta = {
      w: t.width,
      h: t.height,
      ox: t.origin[0],
      oy: t.origin[1],
      empty: t.empty === true,
    };
    fs.writeFileSync(path.join(dir, `${p.tex}.json`), JSON.stringify(meta));
  }

  const out: PieceTexture[] = [];
  for (const p of pieces) {
    const t = base.get(p.tex) as Omit<PieceTexture, "name">;
    out.push({ name: p.tex, ...t });
    if (p.mask) {
      out.push({
        name: `${p.tex}m`,
        ...t,
        png: t.empty ? t.png : await whiteMask(t.png),
      });
    }
  }
  return out;
}

import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

import type { Census, CensusFile } from "../census/types";
import type { PipelinePaths } from "../config";
import { rasterize } from "../raster/resvg";
import { globToRegExp } from "../util/fs";
import { fixHairlines } from "../vector/hairlines";
import { padToGrid } from "../vector/svg-bounds";
import { svgHasContent, trimPng } from "./common";
import type { ShapeWarning } from "./warnings";

export interface IconsOpts {
  only?: string | undefined;
  limit?: number | undefined;
}

export interface IconStageResult {
  code: number;
  /** ficheros de salida (iconos, atlas o imágenes) */
  count: number;
  /** iconos dentro de los atlas */
  icons: number;
  /** de ellos, iconos de objeto (los demás son iconos de hechizo) */
  itemIcons?: number;
  errors: string[];
  warnings: ShapeWarning[];
}

/** Escala del render de los iconos antes de reducirlos (sprint 07, T5). */
export const ICON_RENDER_SCALE = 4;
export const ICON_SIZES = [64, 128] as const;
export const WEBP_ICONS = {
  quality: 92,
  alphaQuality: 100,
  effort: 6,
} as const;

export function loadCensus(paths: PipelinePaths): Census {
  const p = path.join(paths.build, "census.json");
  if (!fs.existsSync(p)) {
    throw new Error(`falta ${p}: ejecuta antes \`pnpm pipeline census\``);
  }
  return JSON.parse(fs.readFileSync(p, "utf8")) as Census;
}

export function selectFiles(
  census: Census,
  pred: (f: CensusFile) => boolean,
  opts: IconsOpts,
): CensusFile[] {
  const re = opts.only ? globToRegExp(opts.only) : null;
  let files = census.files
    .filter((f) => !f.excluded && pred(f) && (!re || re.test(f.path)))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  if (opts.limit !== undefined) files = files.slice(0, opts.limit);
  return files;
}

export const swfAbs = (paths: PipelinePaths, rel: string): string =>
  path.join(paths.rc, ...rel.split("/"));

export const stem = (rel: string): string =>
  path.basename(rel, path.extname(rel));

/** Cuadrado transparente del tamaño pedido. */
export function blank(size: number): Promise<Buffer> {
  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .png()
    .toBuffer();
}

/** SVG de arakne a PNG a escala 4, recortado a su contenido (las "bounds reales"). */
export async function renderIconPng(svg: string): Promise<Buffer | null> {
  if (!svgHasContent(svg)) return null;
  const padded = padToGrid(
    fixHairlines(svg, ICON_RENDER_SCALE),
    ICON_RENDER_SCALE,
  );
  const t = await trimPng(rasterize(padded.svg, ICON_RENDER_SCALE).png);
  return t.empty ? null : t.png;
}

/** Encaja un PNG centrado en un cuadrado de `size` px (transparente alrededor). */
export function fitSquare(png: Buffer, size: number): Promise<Buffer> {
  return sharp(png)
    .resize(size, size, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
      kernel: "lanczos3",
    })
    .png()
    .toBuffer();
}

/** Borra los ficheros de `dir` que ya no corresponden a ninguna salida esperada. */
export function pruneUnlisted(
  dir: string,
  prefix: string,
  wanted: Set<string>,
  ext: string,
): void {
  if (!fs.existsSync(dir)) return;
  const walk = (d: string): void => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) {
        walk(p);
        continue;
      }
      if (!e.name.endsWith(ext)) continue;
      const rel = `${prefix}/${path.relative(dir, p).split(path.sep).join("/")}`;
      if (!wanted.has(rel)) fs.rmSync(p, { force: true });
    }
  };
  walk(dir);
}

/**
 * Resolución por pieza (revisión T8). Una pieza se rasteriza a escala 2 en sus coordenadas
 * locales (`pieces.ts`); si una colocación la amplía (escala efectiva mayor que 1,25, contando las
 * sublíneas que la contienen), en pantalla sale borrosa: el árbol de `1164.swf` se ve emborronado
 * frente al frame de arakne. Esas piezas se rasterizan a escala `2 * res` y el runtime escala el
 * sprite por `1 / res` (`PlainPiece.res`, README §9).
 *
 * Va en un módulo aparte con su propia caché (`sprites-pieces-res/`) para no invalidar las texturas
 * a resolución normal de `pieces.ts`.
 */
import fs from "node:fs";
import path from "node:path";

import { rasterize } from "../raster/resvg";
import { shapesCacheTag, svgHasContent, trimPng } from "../shapes/common";
import { ensureDir } from "../util/fs";
import { exportSymbols } from "../vector/arakne";
import { fixHairlines } from "../vector/hairlines";
import { padToGrid, svgBounds } from "../vector/svg-bounds";
import type { PieceRequest, PieceTexture } from "./pieces";
import type { Matrix6, PartDef, TrackPlacement } from "./types";

/** Escala efectiva a partir de la cual una pieza se rasteriza con más resolución. */
export const RES_THRESHOLD = 1.25;
/** Resolución máxima (escala 8 de rasterizado). */
export const MAX_RES = 4;

const norm = (m: Matrix6): number =>
  Math.max(Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3]));

/** `res` de una escala efectiva máxima: pasos de 0,5 hacia arriba, entre 1 y `MAX_RES`. */
export function resForScale(scale: number): number {
  if (!(scale > RES_THRESHOLD)) return 1;
  return Math.min(MAX_RES, Math.ceil(scale * 2) / 2);
}

/**
 * Escala efectiva máxima de cada textura de pieza: matriz de la colocación por la de las
 * sublíneas que la contienen, recorriendo desde las animaciones.
 */
export function pieceMaxScales(
  anims: Iterable<readonly (readonly TrackPlacement[])[]>,
  subs: ReadonlyMap<string, readonly (readonly TrackPlacement[])[]>,
  parts: ReadonlyMap<string, PartDef>,
): Map<string, number> {
  const out = new Map<string, number>();
  const seen = new Map<string, number>();
  const visit = (
    track: readonly (readonly TrackPlacement[])[],
    s0: number,
  ): void => {
    for (const fr of track) {
      for (const pl of fr) {
        if (pl.clip !== undefined) continue;
        const s = s0 * norm(pl.m);
        if ("sub" in pl) {
          if ((seen.get(pl.sub) ?? 0) >= s - 1e-6) continue;
          seen.set(pl.sub, s);
          const t = subs.get(pl.sub);
          if (t) visit(t, s);
          continue;
        }
        const def = parts.get(pl.part);
        if (def && "tex" in def) {
          out.set(def.tex, Math.max(out.get(def.tex) ?? 0, s));
        }
      }
    }
  };
  for (const a of anims) visit(a, 1);
  return out;
}

export function piecesResCacheTag(): string {
  return shapesCacheTag(["sprites/pieces-res.ts"]);
}

interface CachedMeta {
  w: number;
  h: number;
  ox: number;
  oy: number;
}

const round3 = (v: number): number => Math.round(v * 1000) / 1000;

async function textureAt(
  svg: string,
  scale: number,
): Promise<Omit<PieceTexture, "name"> | null> {
  if (!svgHasContent(svg)) return null;
  const b = svgBounds(svg);
  const padded = padToGrid(fixHairlines(svg, scale), scale);
  const r = rasterize(padded.svg, scale);
  const t = await trimPng(r.png);
  if (t.empty) return null;
  return {
    png: t.png,
    width: t.width,
    height: t.height,
    origin: [round3(b.originX - t.x / scale), round3(b.originY - t.y / scale)],
  };
}

/**
 * Texturas a escala `2 * res` de las piezas pedidas (con caché). Devuelve solo las que se pudieron
 * rasterizar y caben en `maxSide` px; las demás se quedan a resolución normal.
 */
export async function exportHiResPieces(
  swfPath: string,
  swfSha1: string,
  pieces: readonly (PieceRequest & { res: number })[],
  cacheDir: string,
  maxSide: number,
): Promise<Map<string, Omit<PieceTexture, "name"> & { res: number }>> {
  const out = new Map<string, Omit<PieceTexture, "name"> & { res: number }>();
  if (pieces.length === 0) return out;
  const dir = path.join(
    cacheDir,
    "sprites-pieces-res",
    piecesResCacheTag(),
    swfSha1,
  );
  const arakneCache = path.join(cacheDir, "arakne");
  const todo: (PieceRequest & { res: number })[] = [];
  for (const p of pieces) {
    const base = path.join(dir, `${p.tex}@${p.res}`);
    if (fs.existsSync(`${base}.json`)) {
      const m = JSON.parse(fs.readFileSync(`${base}.json`, "utf8")) as
        | CachedMeta
        | { skip: true };
      if ("skip" in m) continue;
      out.set(p.tex, {
        png: fs.readFileSync(`${base}.png`),
        width: m.w,
        height: m.h,
        origin: [m.ox, m.oy],
        res: p.res,
      });
    } else todo.push(p);
  }
  if (todo.length === 0) return out;
  // mismos lotes que pieces.ts: los SVG ya están en la caché de arakne
  const svgs = new Map<string, string | undefined>();
  const byRatio = new Map<number | undefined, typeof todo>();
  for (const p of todo) {
    byRatio.set(p.ratio, [...(byRatio.get(p.ratio) ?? []), p]);
  }
  for (const [ratio, list] of byRatio) {
    const m = await exportSymbols(
      swfPath,
      [...new Set(list.map((p) => String(p.charId)))],
      {
        by: "character",
        allowMissing: true,
        ...(ratio !== undefined ? { frames: [ratio + 1] } : {}),
      },
      arakneCache,
    );
    for (const p of list) svgs.set(p.tex, m.get(String(p.charId))?.[0]);
  }
  ensureDir(dir);
  for (const p of todo) {
    const base = path.join(dir, `${p.tex}@${p.res}`);
    const svg = svgs.get(p.tex);
    const t = svg === undefined ? null : await textureAt(svg, 2 * p.res);
    if (!t || t.width > maxSide || t.height > maxSide) {
      fs.writeFileSync(`${base}.json`, JSON.stringify({ skip: true }));
      continue;
    }
    fs.writeFileSync(`${base}.png`, t.png);
    const meta: CachedMeta = {
      w: t.width,
      h: t.height,
      ox: t.origin[0],
      oy: t.origin[1],
    };
    fs.writeFileSync(`${base}.json`, JSON.stringify(meta));
    out.set(p.tex, { ...t, res: p.res });
  }
  return out;
}

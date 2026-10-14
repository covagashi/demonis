import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

import { encodeWebpRaw, WEBP_BACKGROUND } from "../atlas/webp";
import { detectBitmapOnly } from "../raster/bitmap";
import { directBitmap } from "../raster/direct";
import { rasterize } from "../raster/resvg";
import { parseSwf } from "../swf/parse";
import type { SpriteDef, SwfFile } from "../swf/types";
import { ensureDir } from "../util/fs";
import { exportSymbols } from "../vector/arakne";
import { fixHairlines } from "../vector/hairlines";
import { padToGrid, svgBounds } from "../vector/svg-bounds";
import { SCALE, svgHasContent, trimPng } from "./common";

/** `own`: frames del propio símbolo; `full`: frames de los hijos (`--full-animation`); `first`: solo el 1. */
export type TileMode = "own" | "full" | "first";

export interface TileTask {
  swfAbs: string;
  swfRel: string;
  swfSha1: string;
  family: "ground" | "object";
  /** todos los símbolos de la tarea son de las bibliotecas de fondos de Frigost */
  frigost: boolean;
  mode: TileMode;
  symbols: { id: string; cls: string; frames: number }[];
  /** directorio de resultados: `<CACHE>/shapes-tiles/<tag>` */
  cacheRoot: string;
  arakneCache: string;
}

export interface TextureMeta {
  /** frame 1-based */
  k: number;
  /** PNG recortado, relativo al directorio del símbolo (`null` si el frame está vacío) */
  file: string | null;
  /** tamaño del PNG recortado (px a escala 2) */
  w: number;
  h: number;
  /** lienzo original en px de Flash */
  canvasW: number;
  canvasH: number;
  /** (0,0) del símbolo dentro del lienzo, en px de Flash */
  ox: number;
  oy: number;
  /** desplazamiento del recorte dentro del lienzo (px a escala 2) */
  trimX: number;
  trimY: number;
  empty: boolean;
  /** si está vacío: ¿lo está también el SWF (`swf`) o arakne no pintó lo que sí hay (`arakne`)? */
  emptyBy?: "swf" | "arakne";
}

export interface BackgroundMeta {
  /** WebP, relativo al directorio del símbolo */
  file: string;
  originPx: [number, number];
  sizePx: [number, number];
  /** resolución real, solo si difiere de `sizePx * 2` */
  bitmapPx?: [number, number];
  /** cómo se obtuvo la imagen */
  via: "direct" | "svg";
}

export interface SymbolMeta {
  id: string;
  cls: string;
  /** frames que declara el censo */
  censusFrames: number;
  mode: TileMode;
  textures: TextureMeta[];
  background?: BackgroundMeta;
  warnings: { rule: string; detail: string }[];
}

export type SymbolResult =
  | { ok: true; swfRel: string; meta: SymbolMeta; cached: boolean }
  | { ok: false; swfRel: string; id: string; error: string };

/** Un símbolo de suelo a escala 2 mayor que esto (en cualquier eje) es un fondo suelto. */
export const BACKGROUND_PX = 1024;

const round3 = (v: number): number => Math.round(v * 1000) / 1000;

function symbolDir(task: TileTask): string {
  return path.join(task.cacheRoot, task.swfSha1);
}

/** ¿Se ve algo al llegar a `id`? (formas, bitmaps o texto alcanzables, en cualquier frame) */
function charHasDrawable(sw: SwfFile, id: number, seen: Set<number>): boolean {
  if (seen.has(id)) return false;
  seen.add(id);
  const ch = sw.characters.get(id);
  if (!ch) return false;
  if (ch.kind !== "sprite") return true;
  for (const fr of ch.sprite.frames) {
    for (const p of fr.values()) {
      if (
        p.characterId !== undefined &&
        charHasDrawable(sw, p.characterId, seen)
      )
        return true;
    }
  }
  return false;
}

/** ¿Se ve algo en el frame `idx` (0-based) del sprite? */
function frameHasDrawable(
  sw: SwfFile,
  sprite: SpriteDef,
  idx: number,
): boolean {
  const fr = sprite.frames[idx];
  if (!fr) return false;
  const seen = new Set<number>();
  for (const p of fr.values()) {
    if (p.characterId !== undefined && charHasDrawable(sw, p.characterId, seen))
      return true;
  }
  return false;
}

interface Ctx {
  task: TileTask;
  sw: () => SwfFile;
}

async function writeBackground(
  dir: string,
  id: string,
  img: { data: Buffer; width: number; height: number },
): Promise<string> {
  const file = `${id}.webp`;
  fs.writeFileSync(
    path.join(dir, file),
    await encodeWebpRaw(img, WEBP_BACKGROUND),
  );
  return file;
}

/** Imagen directa del símbolo si es una forma rellena solo con un bitmap; escribe el WebP. */
async function tryDirect(ctx: Ctx, id: string): Promise<BackgroundMeta | null> {
  const sw = ctx.sw();
  const cid = sw.exports.get(id);
  const ch = cid === undefined ? undefined : sw.characters.get(cid);
  if (ch?.kind !== "sprite") return null;
  const d = await directBitmap(sw, ch.sprite);
  if (!d) return null;
  const file = await writeBackground(symbolDir(ctx.task), id, {
    data: d.image.rgba,
    width: d.image.width,
    height: d.image.height,
  });
  const bg: BackgroundMeta = {
    file,
    originPx: d.originPx,
    sizePx: d.sizePx,
    via: "direct",
  };
  if (
    d.bitmapPx[0] !== d.sizePx[0] * SCALE ||
    d.bitmapPx[1] !== d.sizePx[1] * SCALE
  ) {
    bg.bitmapPx = d.bitmapPx;
  }
  return bg;
}

/** Por qué está vacía una textura: el SWF tampoco dibuja nada, o arakne no pintó lo que sí hay. */
function emptyReason(
  ctx: Ctx,
  id: string,
  mode: TileMode,
  k: number,
  allEmpty: boolean,
): "swf" | "arakne" {
  const sw = ctx.sw();
  const cid = sw.exports.get(id);
  const ch = cid === undefined ? undefined : sw.characters.get(cid);
  if (cid === undefined || !ch) return "arakne";
  if (mode === "own" && ch.kind === "sprite") {
    return frameHasDrawable(sw, ch.sprite, k - 1) ? "arakne" : "swf";
  }
  // exportaciones de hijos o de un frame: solo es fallo si NINGÚN frame pinta y el SWF sí tiene algo
  return allEmpty && charHasDrawable(sw, cid, new Set()) ? "arakne" : "swf";
}

async function processSymbol(
  ctx: Ctx,
  sym: { id: string; cls: string; frames: number },
  svgs: string[] | undefined,
  arakneError?: string,
): Promise<SymbolMeta> {
  const { task } = ctx;
  const dir = symbolDir(task);
  const meta: SymbolMeta = {
    id: sym.id,
    cls: sym.cls,
    censusFrames: sym.frames,
    mode: task.mode,
    textures: [],
    warnings: [],
  };

  // 1) imagen directa de los fondos de Frigost (arakne 0.5.3 no pinta sus formas)
  if (task.frigost) {
    const bg = await tryDirect(ctx, sym.id);
    if (bg) {
      meta.background = bg;
      return meta;
    }
  }
  if (!svgs || svgs.length === 0) {
    if (task.frigost) throw new Error("sin SVG de arakne");
    // arakne no sabe pintarlo (p. ej. filtros sin implementar): textura vacía y aviso
    meta.warnings.push({
      rule: "arakneError",
      detail: (arakneError ?? "arakne no produjo SVG")
        .replace(/[A-Za-z]:[\\/][^\s|]*/g, "<ruta>")
        .replace(/\s+/g, " "),
    });
    meta.textures.push({
      k: 1,
      file: null,
      w: 1,
      h: 1,
      canvasW: 1,
      canvasH: 1,
      ox: 0,
      oy: 0,
      trimX: 0,
      trimY: 0,
      empty: true,
      emptyBy: "swf",
    });
    return meta;
  }

  // 2) fondo suelto: un suelo de un solo frame con lienzo demasiado grande
  const first = svgBounds(svgs[0] as string);
  const firstSvg = svgs[0] as string;
  const isBg =
    svgs.length === 1 &&
    svgHasContent(firstSvg) &&
    (task.frigost ||
      (task.family === "ground" &&
        (first.width * SCALE > BACKGROUND_PX ||
          first.height * SCALE > BACKGROUND_PX)));
  if (isBg) {
    if (!task.frigost) {
      const bg = await tryDirect(ctx, sym.id);
      if (bg) {
        meta.background = bg;
        return meta;
      }
    }
    const only = detectBitmapOnly(firstSvg);
    const zoom = only ? only.density : SCALE;
    const padded = padToGrid(fixHairlines(firstSvg, zoom), zoom);
    if (process.env.DC_TRACE)
      fs.appendFileSync(
        process.env.DC_TRACE,
        `bg ${task.swfRel} ${sym.id} ${padded.width}x${padded.height} z${zoom}
`,
      );
    const r = rasterize(padded.svg, zoom);
    const { data, info } = await sharp(r.png)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const file = await writeBackground(dir, sym.id, {
      data,
      width: info.width,
      height: info.height,
    });
    const bg: BackgroundMeta = {
      file,
      originPx: [round3(first.originX), round3(first.originY)],
      sizePx: [round3(padded.width), round3(padded.height)],
      via: "svg",
    };
    if (
      info.width !== Math.round(padded.width * SCALE) ||
      info.height !== Math.round(padded.height * SCALE)
    ) {
      bg.bitmapPx = [info.width, info.height];
    }
    meta.background = bg;
    return meta;
  }

  // 3) textura de atlas por frame
  const allEmpty = svgs.every((s) => !svgHasContent(s));
  for (let i = 0; i < svgs.length; i++) {
    const k = i + 1;
    const svg = svgs[i] as string;
    const b = svgBounds(svg);
    if (!svgHasContent(svg)) {
      meta.textures.push({
        k,
        file: null,
        w: 1,
        h: 1,
        canvasW: b.width,
        canvasH: b.height,
        ox: b.originX,
        oy: b.originY,
        trimX: 0,
        trimY: 0,
        empty: true,
        emptyBy: emptyReason(ctx, sym.id, task.mode, k, allEmpty),
      });
      continue;
    }
    const padded = padToGrid(fixHairlines(svg, SCALE), SCALE);
    if (process.env.DC_TRACE)
      fs.appendFileSync(
        process.env.DC_TRACE,
        `${task.swfRel} ${sym.id} ${k} ${padded.width}x${padded.height}
`,
      );
    const r = rasterize(padded.svg, SCALE);
    const t = await trimPng(r.png);
    let file: string | null = null;
    if (!t.empty) {
      file = `${sym.id}_${k}.png`;
      fs.writeFileSync(path.join(dir, file), t.png);
    }
    meta.textures.push({
      k,
      file,
      w: t.width,
      h: t.height,
      canvasW: padded.width,
      canvasH: padded.height,
      ox: b.originX,
      oy: b.originY,
      trimX: t.x,
      trimY: t.y,
      empty: t.empty,
      ...(t.empty
        ? { emptyBy: emptyReason(ctx, sym.id, task.mode, k, allEmpty) }
        : {}),
    });
  }
  return meta;
}

function failure(
  task: TileTask,
  id: string,
  e: unknown,
): Extract<SymbolResult, { ok: false }> {
  return {
    ok: false,
    swfRel: task.swfRel,
    id,
    error: e instanceof Error ? (e.stack ?? e.message) : String(e),
  };
}

/** Ejecuta una tarea: los símbolos de un SWF que comparten modo de exportación. */
export async function run(task: TileTask): Promise<SymbolResult[]> {
  const dir = symbolDir(task);
  ensureDir(dir);
  let swCache: SwfFile | undefined;
  const ctx: Ctx = {
    task,
    sw: () => {
      swCache ??= parseSwf(fs.readFileSync(task.swfAbs), {
        wantActions: false,
      });
      return swCache;
    },
  };
  const results: SymbolResult[] = [];
  const store = (m: SymbolMeta): void => {
    fs.writeFileSync(path.join(dir, `${m.id}.json`), `${JSON.stringify(m)}\n`);
    results.push({ ok: true, swfRel: task.swfRel, meta: m, cached: false });
  };

  const pending: { id: string; cls: string; frames: number }[] = [];
  for (const sym of task.symbols) {
    const p = path.join(dir, `${sym.id}.json`);
    if (fs.existsSync(p)) {
      const m = JSON.parse(fs.readFileSync(p, "utf8")) as SymbolMeta;
      if (
        m.cls === sym.cls &&
        m.censusFrames === sym.frames &&
        m.mode === task.mode
      ) {
        results.push({ ok: true, swfRel: task.swfRel, meta: m, cached: true });
        continue;
      }
    }
    pending.push(sym);
  }

  // los fondos de Frigost se intentan primero como imagen directa, sin arakne
  const needSvg: typeof pending = [];
  for (const sym of pending) {
    if (!task.frigost) {
      needSvg.push(sym);
      continue;
    }
    try {
      const m = await processSymbol(ctx, sym, undefined).catch((e: unknown) => {
        if (e instanceof Error && e.message === "sin SVG de arakne")
          return null;
        throw e;
      });
      if (m) store(m);
      else needSvg.push(sym);
    } catch (e) {
      results.push(failure(task, sym.id, e));
    }
  }

  if (needSvg.length > 0) {
    const errors = new Map<string, string>();
    const svgs = await exportSymbols(
      task.swfAbs,
      needSvg.map((s) => s.id),
      {
        ...(task.mode === "full" ? { fullAnimation: true } : {}),
        ...(task.mode === "first" ? { frames: [1] } : {}),
        allowMissing: true,
        errors,
      },
      task.arakneCache,
    );
    for (const sym of needSvg) {
      try {
        const m = await processSymbol(
          ctx,
          sym,
          svgs.get(sym.id),
          errors.get(sym.id),
        );
        if (
          task.mode === "own" &&
          sym.frames > 1 &&
          m.textures.length !== sym.frames &&
          !m.background
        ) {
          m.warnings.push({
            rule: "frames",
            detail: `el censo dice ${sym.frames} frames y arakne exportó ${m.textures.length}`,
          });
        }
        store(m);
      } catch (e) {
        results.push(failure(task, sym.id, e));
      }
    }
  }
  return results;
}

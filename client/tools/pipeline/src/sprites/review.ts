/**
 * T8: verificación por recomposición y mosaicos para la revisión visual (OPUS).
 *
 * - `compareSample`: recompone frames de la muestra desde las texturas publicadas y los compara
 *   con el frame completo de arakne (`--full-animation`) a la misma escala, con pixelmatch.
 * - `stageSpritesReview`: escribe `BUILD/review/sprites/` (comparaciones, mosaico de tintes y
 *   el Feca con accesorios).
 */
import fs from "node:fs";
import path from "node:path";
import pixelmatch from "pixelmatch";
import sharp from "sharp";

import type { Census, CensusFile } from "../census/types";
import { PIPELINE_DIR, type PipelinePaths } from "../config";
import { rasterize } from "../raster/resvg";
import { loadCensus } from "../shapes/icon-common";
import { ensureDir } from "../util/fs";
import { stableStringifyPretty } from "../util/json";
import { exportSymbols } from "../vector/arakne";
import { fixHairlines } from "../vector/hairlines";
import { padToGrid, svgBounds } from "../vector/svg-bounds";
import {
  AtlasReader,
  type Colors,
  type ComposeAccessory,
  type ComposeTexture,
  composeFrameSvg,
} from "./compose-svg";
import { readSpriteMeta } from "./packed";
import type { AccessoryMeta, PartsSpriteMeta } from "./types";

/** Umbral inicial del sprint: menos del 1 % de píxeles distintos. */
export const MISMATCH_THRESHOLD = 0.01;
/**
 * Sensibilidad de pixelmatch (0 estricto, 1 permisivo). Decisión provisional: 0,2. Con el valor por
 * defecto de la librería (0,1) el remuestreo de las piezas a escala 2 marca como distintos el 4-5 %
 * de los píxeles de borde de una muestra que se ve idéntica; a 0,2 queda por debajo del 0,5 %.
 */
export const PIXEL_THRESHOLD = 0.2;
export const PIXEL_THRESHOLD_STRICT = 0.1;

export interface KnownSpriteIssue {
  /** `gfx/anim` o solo `gfx` */
  match: string;
  reason: string;
}

export function loadSpriteKnownIssues(): KnownSpriteIssue[] {
  const p = path.join(PIPELINE_DIR, "sprites", "known-issues.json");
  if (!fs.existsSync(p)) return [];
  const raw = JSON.parse(fs.readFileSync(p, "utf8")) as KnownSpriteIssue[];
  for (const k of raw) {
    if (!k.match || !k.reason) {
      throw new Error(
        `sprites/known-issues.json: entrada inválida ${JSON.stringify(k)}`,
      );
    }
  }
  return raw;
}

export interface SampleItem {
  /** `converted`: el censo lo hornea y sale en piezas por la política de la revisión T8 */
  group: "class" | "monster" | "mount" | "converted";
  gfx: number;
  rel: string;
}

const CLASSES = [10, 30, 50, 70, 90, 110, 121];
/**
 * Ficheros que el censo hornea y la etapa dejó horneados (aviso `bakedFallback` en
 * `BUILD/sprites-warnings.json`): no entran en el grupo `converted` de la muestra.
 */
export function bakedFallbackFiles(paths: PipelinePaths): Set<string> {
  const p = path.join(paths.build, "sprites-warnings.json");
  if (!fs.existsSync(p)) return new Set();
  const w = JSON.parse(fs.readFileSync(p, "utf8")) as {
    warnings: { code: string; file: string }[];
  };
  return new Set(
    w.warnings.filter((x) => x.code === "bakedFallback").map((x) => x.file),
  );
}
const gfxOf = (f: CensusFile): number => Number(path.basename(f.path, ".swf"));

/**
 * Muestra fija de T8: 7 clases, 20 monstruos (modo piezas del censo), 5 monturas y 10 monstruos
 * que el censo hornea y salen en piezas (revisión T8).
 */
export function reviewSample(
  census: Census,
  bakedFallback: ReadonlySet<string> = new Set(),
): SampleItem[] {
  const parts = census.files
    .filter(
      (f) =>
        f.category === "sprite" &&
        !f.excluded &&
        f.sub === "actor" &&
        f.sprite?.mode === "parts",
    )
    .sort((a, b) => gfxOf(a) - gfxOf(b));
  const classes = parts.filter((f) => CLASSES.includes(gfxOf(f)));
  const mounts = parts.filter((f) => f.sprite?.hasMountLayers);
  const others = parts.filter(
    (f) => !f.sprite?.hasMountLayers && gfxOf(f) > 130,
  );
  const spread = <T>(xs: T[], n: number): T[] =>
    n >= xs.length
      ? xs
      : Array.from(
          { length: n },
          (_, i) => xs[Math.floor((i * xs.length) / n)] as T,
        );
  const make = (g: SampleItem["group"], fs_: CensusFile[]): SampleItem[] =>
    fs_.map((f) => ({ group: g, gfx: gfxOf(f), rel: f.path }));
  const converted = census.files
    .filter(
      (f) =>
        f.category === "sprite" &&
        !f.excluded &&
        f.sub === "actor" &&
        f.sprite?.mode === "baked" &&
        !bakedFallback.has(f.path),
    )
    .sort((a, b) => gfxOf(a) - gfxOf(b));
  return [
    ...make("class", classes),
    ...make("monster", spread(others, 20)),
    ...make("mount", spread(mounts, 5)),
    ...make("converted", spread(converted, 10)),
  ];
}

export interface Loaded {
  meta: PartsSpriteMeta;
  reader: AtlasReader;
  dir: string;
}

export function loadSprite(
  paths: PipelinePaths,
  gfx: number,
  kind = "sprites",
): Loaded {
  const dir = path.join(paths.out, kind, String(gfx));
  const meta = readSpriteMeta(dir);
  if (meta.mode !== "parts") {
    throw new Error(`${kind}/${gfx} no está en modo piezas`);
  }
  return { meta, reader: new AtlasReader(dir, meta.atlases), dir };
}

export async function loadAccessory(
  paths: PipelinePaths,
  symbol: string,
): Promise<ComposeAccessory | undefined> {
  const dir = path.join(paths.out, "accessories", symbol);
  if (!fs.existsSync(path.join(dir, "meta.json"))) return undefined;
  const meta = JSON.parse(
    fs.readFileSync(path.join(dir, "meta.json"), "utf8"),
  ) as AccessoryMeta;
  const reader = new AtlasReader(dir, meta.atlases);
  const lookup = await reader.preload(reader.names());
  return { meta, texture: lookup };
}

/** Animaciones de la muestra: las del sprint si existen; si no, las primeras en R. */
export function sampleAnims(meta: PartsSpriteMeta): string[] {
  const want = ["staticR", "walkR", "anim0R"];
  const have = want.filter((a) => meta.anims[a]);
  if (have.length > 0) return have;
  const alt = Object.keys(meta.anims)
    .filter((a) => /^(static|walk)[RSF](_Front|_Back)?$/.test(a))
    .sort();
  return alt.length > 0
    ? alt.slice(0, 2)
    : Object.keys(meta.anims).sort().slice(0, 1);
}

/** Frames a comparar de una animación: primero, central y último. */
export function sampleFrames(frames: number): number[] {
  return [...new Set([0, Math.floor((frames - 1) / 2), frames - 1])];
}

export interface FrameComparison {
  gfx: number;
  anim: string;
  frame: number;
  width: number;
  height: number;
  /** píxeles distintos / píxeles con contenido en alguno de los dos (sensibilidad `PIXEL_THRESHOLD`) */
  mismatch: number;
  /** lo mismo con la sensibilidad por defecto de pixelmatch (0,1) */
  mismatchStrict: number;
  /** píxeles distintos / píxeles totales */
  mismatchTotal: number;
  covered: number;
  reference: Buffer;
  recomposed: Buffer;
  diff: Buffer;
}

async function rawRgba(png: Buffer): Promise<Buffer> {
  return sharp(png).ensureAlpha().raw().toBuffer();
}

/** Todas las texturas que usa un frame (por si el buscador necesita precargarlas). */
function texturesUsed(meta: PartsSpriteMeta): string[] {
  const out = new Set<string>();
  for (const d of Object.values(meta.parts)) {
    if ("tex" in d) {
      out.add(d.tex);
      out.add(`${d.tex}m`);
    }
  }
  return [...out];
}

/** Recompone `frame` de `anim` y lo compara con el de arakne (`--full-animation`). */
export async function compareFrame(
  l: Loaded,
  anim: string,
  frame: number,
  reference: string[],
  lookup: (tex: string) => ComposeTexture | undefined,
): Promise<FrameComparison> {
  const refSvg = reference[Math.min(frame, reference.length - 1)] as string;
  const padded = padToGrid(fixHairlines(refSvg, 2), 2);
  const b = svgBounds(padded.svg);
  const ref = rasterize(padded.svg, 2);
  const svg = composeFrameSvg(l.meta, anim, frame, lookup, {
    nested: "arakne",
    scale: 2,
    canvas: {
      width: padded.width,
      height: padded.height,
      originX: b.originX,
      originY: b.originY,
    },
  });
  const comp = rasterize(svg, 2);
  const w = Math.min(ref.width, comp.width);
  const h = Math.min(ref.height, comp.height);
  const crop = async (png: Buffer): Promise<Buffer> =>
    rawRgba(
      await sharp(png)
        .extract({ left: 0, top: 0, width: w, height: h })
        .png()
        .toBuffer(),
    );
  const a = await crop(ref.png);
  const c = await crop(comp.png);
  const diff = Buffer.alloc(w * h * 4);
  const bad = pixelmatch(a, c, diff, w, h, {
    threshold: PIXEL_THRESHOLD,
    includeAA: false,
  });
  const badStrict = pixelmatch(a, c, undefined, w, h, {
    threshold: PIXEL_THRESHOLD_STRICT,
    includeAA: false,
  });
  let covered = 0;
  for (let i = 3; i < a.length; i += 4) {
    if ((a[i] as number) > 8 || (c[i] as number) > 8) covered++;
  }
  return {
    gfx: l.meta.gfxId,
    anim,
    frame,
    width: w,
    height: h,
    mismatch: covered === 0 ? 0 : bad / covered,
    mismatchStrict: covered === 0 ? 0 : badStrict / covered,
    mismatchTotal: bad / (w * h),
    covered,
    reference: a,
    recomposed: c,
    diff,
  };
}

export interface SampleResult {
  comparisons: Omit<FrameComparison, "reference" | "recomposed" | "diff">[];
  over: string[];
}

/** Compara la muestra fija; `each` recibe también las imágenes (para los mosaicos). */
export async function compareSample(
  paths: PipelinePaths,
  opts: { each?: (c: FrameComparison) => Promise<void>; only?: number[] } = {},
): Promise<SampleResult> {
  const census = loadCensus(paths);
  const known = loadSpriteKnownIssues();
  const comparisons: SampleResult["comparisons"] = [];
  const over: string[] = [];
  for (const item of reviewSample(census, bakedFallbackFiles(paths))) {
    if (opts.only && !opts.only.includes(item.gfx)) continue;
    const l = loadSprite(paths, item.gfx);
    const lookup = await l.reader.preload(
      texturesUsed(l.meta).filter((t) => l.reader.has(t)),
    );
    for (const anim of sampleAnims(l.meta)) {
      const abs = path.join(paths.rc, ...item.rel.split("/"));
      const refs = (
        await exportSymbols(
          abs,
          [anim],
          { fullAnimation: true, allowMissing: true },
          path.join(paths.cache, "arakne"),
        )
      ).get(anim);
      const a = l.meta.anims[anim];
      if (!refs || refs.length === 0 || !a) continue;
      for (const f of sampleFrames(a.frames)) {
        const c = await compareFrame(l, anim, f, refs, lookup);
        const { reference: _r, recomposed: _c, diff: _d, ...rest } = c;
        comparisons.push(rest);
        await opts.each?.(c);
        const isKnown = known.some(
          (k) =>
            k.match === `${item.gfx}/${anim}` || k.match === String(item.gfx),
        );
        if (c.mismatch >= MISMATCH_THRESHOLD && !isKnown) {
          over.push(
            `${item.gfx} ${anim} f${f}: ${(c.mismatch * 100).toFixed(2)} % (${c.covered} px con contenido)`,
          );
        }
      }
    }
  }
  return { comparisons, over };
}

// ---------------------------------------------------------------------------
// Mosaicos
// ---------------------------------------------------------------------------

const CELL = 192;

async function cell(raw: Buffer, w: number, h: number): Promise<Buffer> {
  return sharp(raw, { raw: { width: w, height: h, channels: 4 } })
    .resize(CELL, CELL, {
      fit: "contain",
      background: { r: 245, g: 245, b: 245, alpha: 1 },
    })
    .flatten({ background: { r: 245, g: 245, b: 245 } })
    .png()
    .toBuffer();
}

async function mosaic(
  cells: Buffer[],
  perRow: number,
  file: string,
): Promise<void> {
  const rows = Math.ceil(cells.length / perRow);
  await sharp({
    create: {
      width: perRow * CELL,
      height: Math.max(1, rows) * CELL,
      channels: 3,
      background: { r: 255, g: 255, b: 255 },
    },
  })
    .composite(
      cells.map((input, i) => ({
        input,
        left: (i % perRow) * CELL,
        top: Math.floor(i / perRow) * CELL,
      })),
    )
    .png()
    .toFile(file);
}

const TINT: Colors = [0xff0000, 0x00ff00, 0x0000ff];

export interface ReviewOutput {
  dir: string;
  comparisons: number;
  over: string[];
  tintCells: number;
}

export async function stageSpritesReview(
  paths: PipelinePaths,
): Promise<ReviewOutput & { code: number }> {
  const dir = path.join(paths.build, "review", "sprites");
  ensureDir(dir);
  const census = loadCensus(paths);

  // 1) comparaciones: arakne | recompuesto | diferencia
  const cmpCells: Buffer[] = [];
  const cmpIndex: Record<string, unknown>[] = [];
  const sample = await compareSample(paths, {
    each: async (c) => {
      cmpCells.push(
        await cell(c.reference, c.width, c.height),
        await cell(c.recomposed, c.width, c.height),
        await cell(c.diff, c.width, c.height),
      );
      cmpIndex.push({
        row: cmpIndex.length,
        gfx: c.gfx,
        anim: c.anim,
        frame: c.frame,
        mismatchPercent: Number((c.mismatch * 100).toFixed(2)),
        mismatchStrictPercent: Number((c.mismatchStrict * 100).toFixed(2)),
        coveredPx: c.covered,
      });
    },
  });
  await mosaic(cmpCells, 12, path.join(dir, "recomposicion.png"));

  // 2) tintes: la muestra con zona1=#ff0000, zona2=#00ff00, zona3=#0000ff
  const tintCells: Buffer[] = [];
  const tintIndex: Record<string, unknown>[] = [];
  for (const item of reviewSample(census, bakedFallbackFiles(paths))) {
    const l = loadSprite(paths, item.gfx);
    const lookup = await l.reader.preload(
      texturesUsed(l.meta).filter((t) => l.reader.has(t)),
    );
    const anim = sampleAnims(l.meta)[0];
    if (!anim) continue;
    const svg = composeFrameSvg(l.meta, anim, 0, lookup, {
      nested: "age",
      scale: 2,
      colors: TINT,
      mountColors: TINT,
    });
    const r = rasterize(svg, 2);
    tintCells.push(await cell(await rawRgba(r.png), r.width, r.height));
    tintIndex.push({
      row: tintIndex.length,
      gfx: item.gfx,
      group: item.group,
      anim,
      frame: 0,
    });
  }

  // 3) el Feca (10) con sombrero 16_249, capa 17_164, escudo y mascota 18_61
  const acc = new Map<string, ComposeAccessory>();
  for (const sym of ["16_249", "17_164", "82_54", "18_61"]) {
    const a = await loadAccessory(paths, sym);
    if (a) acc.set(sym, a);
  }
  const feca = loadSprite(paths, 10);
  const fecaLookup = await feca.reader.preload(
    texturesUsed(feca.meta).filter((t) => feca.reader.has(t)),
  );
  const slots: Record<number, ComposeAccessory> = {};
  const put = (slot: number, sym: string): void => {
    const a = acc.get(sym);
    if (a) slots[slot] = a;
  };
  put(1, "16_249");
  put(2, "17_164");
  put(3, "18_61");
  put(4, "82_54");
  for (const anim of ["staticR", "walkR"]) {
    if (!feca.meta.anims[anim]) continue;
    for (const f of [0, 4]) {
      // lienzo ampliado: los accesorios salen de los límites del cuerpo
      const b = feca.meta.anims[anim]?.boundsPx ?? [0, 0, 0, 0];
      const pad = 18;
      const svg = composeFrameSvg(feca.meta, anim, f, fecaLookup, {
        nested: "age",
        scale: 2,
        canvas: {
          width: b[1] - b[0] + 2 * pad,
          height: b[3] - b[2] + 2 * pad,
          originX: -b[0] + pad,
          originY: -b[2] + pad,
        },
        colors: [0xd0a060, 0x3060c0, 0xc03030],
        accessories: slots,
        direction: 1,
      });
      const r = rasterize(svg, 2);
      tintCells.push(await cell(await rawRgba(r.png), r.width, r.height));
      tintIndex.push({
        row: tintIndex.length,
        gfx: 10,
        group: "feca-accesorios",
        anim,
        frame: f,
        accessories: [...acc.keys()],
      });
    }
  }
  await mosaic(tintCells, 12, path.join(dir, "tintes.png"));

  fs.writeFileSync(
    path.join(dir, "index.json"),
    stableStringifyPretty({
      note: "filas de 12 celdas en orden de lectura. recomposicion.png va en tríos (arakne, recompuesto, diferencia). tintes.png: zona1=#ff0000, zona2=#00ff00, zona3=#0000ff; las últimas celdas son el Feca con accesorios y colores propios",
      threshold: MISMATCH_THRESHOLD,
      recomposicion: cmpIndex,
      tintes: tintIndex,
      comandos: {
        regenerar: "pnpm pipeline sprites-review",
        comparar:
          "DC_JOBS_HIGH=2 pnpm vitest run --project pipeline-rc sprites-compose",
        ffdec:
          "java -Xmx1536m -jar tools/pipeline/vendor/ffdec/ffdec.jar -format sprite:png -selectid <id de carácter> -export sprite <dir> <swf>",
      },
    }),
  );
  console.log(
    `sprites-review: ${cmpIndex.length} comparaciones, ${sample.over.length} sobre el umbral, ${tintCells.length} celdas de tintes en ${dir}`,
  );
  return {
    dir,
    comparisons: cmpIndex.length,
    over: sample.over,
    tintCells: tintCells.length,
    code: 0,
  };
}

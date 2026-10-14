/**
 * Objetos animados de mapa compuestos por piezas (sprint 13 T9, pregunta 11). El sprint 07 hornea
 * cada frame de un `anim_loop` (o `anim_child`) entero: el objeto 242 es un decorado fijo con un
 * hijo animado de 969 frames, así que sus 969 texturas de 551x663 px repiten el decorado (1.350 MiB
 * de RGBA). Aquí se publica el mismo export en modo piezas, como un `SpriteMeta` de `kind "object"`
 * con una sola animación `_root` (el modelo de sublíneas del sprint 08: el decorado son piezas
 * fijas y el hijo, una sub con su propia cabeza lectora).
 *
 * Salida: `OUT/tiles/composed/<id>/{meta.json.gz, atlas-<n>.{webp,json}}` y
 * `OUT/tiles/composed/index.json` = `{ "objects": [<id>, ...] }` con los que pasan la paridad.
 * Paridad: el frame `n` del horneado es el tick `n` de la reproducción compuesta (simulación de
 * `playback.ts`, la del runtime); se comparan el primero, el central y el último con pixelmatch.
 * Los frames horneados siguen en `tiles/atlas/` (el renderer sin `sprites` los usa).
 */
import fs from "node:fs";
import path from "node:path";

import pixelmatch from "pixelmatch";
import sharp from "sharp";

import type { PixiSheet } from "../atlas/pixi-sheet";
import type { Census } from "../census/types";
import type { PipelinePaths } from "../config";
import { rasterize } from "../raster/resvg";
import {
  AtlasReader,
  type ComposeTexture,
  composeFrameSvg,
} from "../sprites/compose-svg";
import { processParts, type SpriteTask } from "../sprites/file";
import { readSpriteMeta } from "../sprites/packed";
import { type SimTick, type SimTimeline, simulate } from "../sprites/playback";
import {
  loadSpriteKnownIssues,
  MISMATCH_THRESHOLD,
  PIXEL_THRESHOLD,
} from "../sprites/review";
import {
  type PartsSpriteMeta,
  type PartsTimeline,
  ROOT_ANIM,
  type SpriteWarning,
  type TimelineEvent,
} from "../sprites/types";
import { ensureDir } from "../util/fs";
import { sha1File } from "../util/hash";
import { stableStringify } from "../util/json";
import type { TileEntry } from "./tiles";

/** Carpeta de salida, relativa a OUT. */
export const COMPOSED_DIR = path.join("tiles", "composed");
export const COMPOSED_INDEX = "index.json";
/** Informe de la etapa, relativo a BUILD. */
export const COMPOSED_REPORT = "tiles-composed.json";
/** Se componen los objetos animados cuyas texturas horneadas suman más que esto (RGBA). */
export const COMPOSE_MIN_BYTES = 16 * 1024 * 1024;

const MIB = 1024 * 1024;

interface TilesJson {
  object: Record<string, TileEntry>;
  atlases: string[];
}

interface FrameRef {
  /** página (`tiles/atlas/object-34.json`) */
  sheet: string;
  frame: { x: number; y: number; w: number; h: number };
  sourceSize: { w: number; h: number };
  spriteSourceSize: { x: number; y: number; w: number; h: number };
  anchor: { x: number; y: number };
}

/** Índice de las texturas de objeto de `tiles.json` (nombre -> página y caja) y tamaño de página. */
export class TileFrames {
  readonly frames = new Map<string, FrameRef>();
  readonly pages = new Map<string, { w: number; h: number; image: string }>();
  private readonly images = new Map<string, Buffer>();

  constructor(private readonly out: string) {
    const tiles = readTiles(out);
    for (const a of tiles.atlases) {
      if (!a.includes("/object-")) continue;
      const sheet = JSON.parse(
        fs.readFileSync(path.join(out, a), "utf8"),
      ) as PixiSheet & {
        frames: Record<
          string,
          { spriteSourceSize: FrameRef["spriteSourceSize"] }
        >;
      };
      this.pages.set(a, {
        w: sheet.meta.size.w,
        h: sheet.meta.size.h,
        image: path.posix.join(path.posix.dirname(a), sheet.meta.image),
      });
      for (const [name, f] of Object.entries(sheet.frames)) {
        this.frames.set(name, {
          sheet: a,
          frame: f.frame,
          sourceSize: f.sourceSize,
          spriteSourceSize: f.spriteSourceSize,
          anchor: f.anchor,
        });
      }
    }
  }

  /** Lienzo del frame en px a escala 2, con su (0,0) en px de Flash y su imagen RGBA. */
  async render(name: string): Promise<{
    width: number;
    height: number;
    originX: number;
    originY: number;
    png: Buffer;
  }> {
    const f = this.frames.get(name);
    if (!f) throw new Error(`sin textura ${name} en los atlas de objetos`);
    const page = this.pages.get(f.sheet) as { image: string };
    let img = this.images.get(page.image);
    if (!img) {
      img = fs.readFileSync(path.join(this.out, page.image));
      this.images.clear(); // una página en memoria cada vez
      this.images.set(page.image, img);
    }
    const crop = await sharp(img)
      .extract({
        left: f.frame.x,
        top: f.frame.y,
        width: f.frame.w,
        height: f.frame.h,
      })
      .png()
      .toBuffer();
    const png = await sharp({
      create: {
        width: f.sourceSize.w,
        height: f.sourceSize.h,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([
        {
          input: crop,
          left: f.spriteSourceSize.x,
          top: f.spriteSourceSize.y,
        },
      ])
      .png()
      .toBuffer();
    return {
      width: f.sourceSize.w,
      height: f.sourceSize.h,
      originX: (f.anchor.x * f.sourceSize.w) / 2,
      originY: (f.anchor.y * f.sourceSize.h) / 2,
      png,
    };
  }
}

function readTiles(out: string): TilesJson {
  const p = path.join(out, "tiles", "tiles.json");
  if (!fs.existsSync(p)) {
    throw new Error(`falta ${p}: ejecuta antes \`pnpm pipeline shapes-tiles\``);
  }
  return JSON.parse(fs.readFileSync(p, "utf8")) as TilesJson;
}

export interface ComposedCandidate {
  id: number;
  /** librería de origen (`clips/gfx/o1.swf`) */
  rel: string;
  /** frames horneados (`tiles.json`) */
  frames: number;
  child: boolean;
  /** RGBA de las texturas horneadas */
  bakedBytes: number;
  /** RGBA de las páginas de 2.048 que contienen alguno de sus frames (lo que sube `TileLibrary`) */
  bakedPageBytes: number;
  /** parte proporcional (por área) de los WebP de esas páginas: su peso en disco */
  bakedDiskBytes: number;
}

/**
 * Candidatos: entradas de objeto `anim_loop` (con o sin `child`) de `tiles.json` cuyas texturas
 * suman más de `COMPOSE_MIN_BYTES`, con la librería de la que salieron (la elegida en los duplicados).
 */
export function composedCandidates(
  paths: PipelinePaths,
  census: Census,
  frames: TileFrames = new TileFrames(paths.out),
): ComposedCandidate[] {
  const tiles = readTiles(paths.out);
  const chosen = new Map(census.duplicates.map((d) => [d.id, d.chosen]));
  const libOf = new Map<string, string>();
  for (const f of census.files) {
    if (f.category !== "object" || !f.symbols) continue;
    const baseName = f.path.slice(f.path.lastIndexOf("/") + 1);
    for (const id of Object.keys(f.symbols)) {
      if ((chosen.get(id) ?? baseName) === baseName) libOf.set(id, f.path);
    }
  }
  const pageDisk = new Map<string, number>();
  const diskOf = (sheet: string): number => {
    let n = pageDisk.get(sheet);
    if (n === undefined) {
      const p = frames.pages.get(sheet) as { image: string };
      n =
        fs.statSync(path.join(paths.out, p.image)).size +
        fs.statSync(path.join(paths.out, sheet)).size;
      pageDisk.set(sheet, n);
    }
    return n;
  };
  const out: ComposedCandidate[] = [];
  for (const [id, e] of Object.entries(tiles.object)) {
    if (e.kind !== "anim_loop") continue;
    let bytes = 0;
    let disk = 0;
    const sheets = new Set<string>();
    for (const t of e.tex ?? []) {
      const f = frames.frames.get(t);
      if (!f) continue;
      bytes += f.frame.w * f.frame.h * 4;
      sheets.add(f.sheet);
      const pg = frames.pages.get(f.sheet) as { w: number; h: number };
      disk += (diskOf(f.sheet) * f.frame.w * f.frame.h) / (pg.w * pg.h);
    }
    if (bytes <= COMPOSE_MIN_BYTES) continue;
    const rel = libOf.get(id);
    if (rel === undefined) throw new Error(`o${id}: sin librería en el censo`);
    let pageBytes = 0;
    for (const s of sheets) {
      const pg = frames.pages.get(s) as { w: number; h: number };
      pageBytes += pg.w * pg.h * 4;
    }
    out.push({
      id: Number(id),
      rel,
      frames: e.frames ?? e.tex?.length ?? 1,
      child: e.child === true,
      bakedBytes: bytes,
      bakedPageBytes: pageBytes,
      bakedDiskBytes: Math.round(disk),
    });
  }
  return out.sort((a, b) => a.id - b.id);
}

/** Vista de simulación (`playback.ts`) de una línea de tiempo publicada en modo piezas. */
export function simTimelineOfParts(tl: PartsTimeline): SimTimeline {
  const events = new Map<number, TimelineEvent[]>();
  for (const e of tl.events) {
    const l = events.get(e.f) ?? [];
    l.push(e);
    events.set(e.f, l);
  }
  const subsAt = tl.track.map((fr) =>
    fr.flatMap((p) =>
      "sub" in p ? [{ d: p.d, sub: Number(p.sub), i: p.i }] : [],
    ),
  );
  return {
    frames: tl.frames,
    deadFrames: tl.deadFrames,
    events,
    subsAt: (f) => subsAt[f] ?? [],
  };
}

/** Ticks `0..count-1` de la reproducción de `_root` (con el bucle que encuentre la simulación). */
export function playbackTicks(meta: PartsSpriteMeta, count: number): SimTick[] {
  const root = meta.anims[ROOT_ANIM];
  if (!root) throw new Error(`${meta.gfxId}: sin animación ${ROOT_ANIM}`);
  const subs = new Map(
    Object.entries(meta.subs).map(([k, tl]) => [
      Number(k),
      simTimelineOfParts(tl),
    ]),
  );
  const sim = simulate(simTimelineOfParts(root), subs, count + 1);
  const ticks = sim.ticks;
  if (ticks.length === 0) throw new Error(`${meta.gfxId}: simulación vacía`);
  const out: SimTick[] = [];
  const from = sim.loopFrom ?? ticks.length - 1;
  for (let t = 0; t < count; t++) {
    if (t < ticks.length) out.push(ticks[t] as SimTick);
    else {
      const span = ticks.length - from;
      out.push(ticks[from + ((t - from) % Math.max(1, span))] as SimTick);
    }
  }
  return out;
}

export interface ComposedComparison {
  /** tick (= frame horneado `tick + 1`) */
  tick: number;
  width: number;
  height: number;
  /** píxeles distintos / píxeles con contenido en alguno de los dos (pixelmatch 0,2) */
  mismatch: number;
  covered: number;
}

/** Frames a comparar: primero, central y último. */
export function parityTicks(frames: number): number[] {
  return [...new Set([0, Math.floor((frames - 1) / 2), frames - 1])];
}

async function rawRgba(png: Buffer, w: number, h: number): Promise<Buffer> {
  return sharp(png)
    .ensureAlpha()
    .extract({ left: 0, top: 0, width: w, height: h })
    .raw()
    .toBuffer();
}

/**
 * Recompone los ticks pedidos de un objeto publicado y los compara con sus frames horneados.
 * `diffDir`: si existe, escribe `<id>-t<tick>-{baked,composed,diff}.png` de cada comparación.
 */
export async function compareComposed(
  paths: PipelinePaths,
  id: number,
  frames: TileFrames,
  bakedFrames: number,
  ticks: readonly number[] = parityTicks(bakedFrames),
  diffDir?: string,
): Promise<ComposedComparison[]> {
  const dir = path.join(paths.out, COMPOSED_DIR, String(id));
  const meta = readSpriteMeta(dir);
  if (meta.mode !== "parts") throw new Error(`o${id}: no está en modo piezas`);
  const reader = new AtlasReader(dir, meta.atlases);
  const lookup = await reader.preload(reader.names());
  const sim = playbackTicks(meta, Math.max(...ticks) + 1);
  const out: ComposedComparison[] = [];
  for (const t of ticks) {
    const ref = await frames.render(`o${id}_f${t + 1}`);
    const tick = sim[t] as SimTick;
    const svg = composeFrameSvg(
      meta,
      ROOT_ANIM,
      tick.f,
      lookup as (tex: string) => ComposeTexture | undefined,
      {
        nested: "tick",
        tick: { subs: tick.subs },
        scale: 2,
        canvas: {
          width: ref.width / 2,
          height: ref.height / 2,
          originX: ref.originX,
          originY: ref.originY,
        },
      },
    );
    const comp = rasterize(svg, 2);
    const w = Math.min(ref.width, comp.width);
    const h = Math.min(ref.height, comp.height);
    const a = await rawRgba(ref.png, w, h);
    const c = await rawRgba(comp.png, w, h);
    const diff = Buffer.alloc(w * h * 4);
    const bad = pixelmatch(a, c, diff, w, h, {
      threshold: PIXEL_THRESHOLD,
      includeAA: false,
    });
    let covered = 0;
    for (let i = 3; i < a.length; i += 4) {
      if ((a[i] as number) > 8 || (c[i] as number) > 8) covered++;
    }
    if (diffDir) {
      ensureDir(diffDir);
      const save = (buf: Buffer, tag: string) =>
        sharp(buf, { raw: { width: w, height: h, channels: 4 } })
          .png()
          .toFile(path.join(diffDir, `${id}-t${t}-${tag}.png`));
      await save(a, "baked");
      await save(c, "composed");
      await save(diff, "diff");
    }
    out.push({
      tick: t,
      width: w,
      height: h,
      mismatch: covered === 0 ? 0 : bad / covered,
      covered,
    });
  }
  return out;
}

/** Firma de `sprites/known-issues.json` para un objeto compuesto. */
export const composedKnownKey = (id: number): string => `object/${id}`;

export interface ComposedObjectReport extends ComposedCandidate {
  ok: boolean;
  /** firmado en `sprites/known-issues.json` */
  known: boolean;
  /**
   * Las páginas compuestas pesan más que las texturas horneadas (formas morph con un ratio por
   * frame, como el 85): se queda horneado y no entra en el índice.
   */
  heavier: boolean;
  error?: string;
  /** piezas, texturas y frames de la pista de `_root` */
  pieces: number;
  textures: number;
  /** bytes en disco de la carpeta compuesta (meta + atlas) */
  composedDiskBytes: number;
  /** RGBA de las páginas del atlas compuesto (lo que sube `SpriteLibrary.loadAnims`) */
  composedPageBytes: number;
  /** RGBA de sus texturas */
  composedTexBytes: number;
  special: boolean;
  comparisons: ComposedComparison[];
  warnings: SpriteWarning[];
}

export interface TilesComposedResult {
  code: number;
  objects: ComposedObjectReport[];
  index: number[];
  errors: string[];
}

function atlasBytes(dir: string): {
  disk: number;
  pages: number;
  textures: number;
} {
  let disk = 0;
  let pages = 0;
  let textures = 0;
  for (const f of fs.readdirSync(dir)) {
    disk += fs.statSync(path.join(dir, f)).size;
    if (!/^atlas-\d+\.json$/.test(f)) continue;
    const sheet = JSON.parse(
      fs.readFileSync(path.join(dir, f), "utf8"),
    ) as PixiSheet;
    pages += sheet.meta.size.w * sheet.meta.size.h * 4;
    for (const fr of Object.values(sheet.frames)) {
      textures += fr.frame.w * fr.frame.h * 4;
    }
  }
  return { disk, pages, textures };
}

function loadCensusFile(paths: PipelinePaths): Census {
  const p = path.join(paths.build, "census.json");
  if (!fs.existsSync(p)) {
    throw new Error(`falta ${p}: ejecuta antes \`pnpm pipeline census\``);
  }
  return JSON.parse(fs.readFileSync(p, "utf8")) as Census;
}

const fmt = (b: number): string => `${(b / MIB).toFixed(1)} MiB`;

/** Etapa `pnpm pipeline tiles-composed`. `only`: ids separados por comas. */
export async function stageTilesComposed(
  paths: PipelinePaths,
  opts: { only?: string } = {},
): Promise<TilesComposedResult> {
  const t0 = Date.now();
  const census = loadCensusFile(paths);
  const frames = new TileFrames(paths.out);
  const all = composedCandidates(paths, census, frames);
  const wanted = opts.only
    ? new Set(opts.only.split(",").map((s) => Number(s.trim())))
    : null;
  const list = wanted ? all.filter((c) => wanted.has(c.id)) : all;
  const known = loadSpriteKnownIssues();
  const root = path.join(paths.out, COMPOSED_DIR);
  ensureDir(root);
  const errors: string[] = [];
  const objects: ComposedObjectReport[] = [];
  const diffDir = path.join(paths.build, "review", "tiles-composed");
  fs.rmSync(diffDir, { recursive: true, force: true });

  for (const c of list) {
    const outDir = path.join(root, String(c.id));
    const abs = path.join(paths.rc, ...c.rel.split("/"));
    const report: ComposedObjectReport = {
      ...c,
      ok: false,
      known: known.some((k) => k.match === composedKnownKey(c.id)),
      heavier: false,
      pieces: 0,
      textures: 0,
      composedDiskBytes: 0,
      composedPageBytes: 0,
      composedTexBytes: 0,
      special: false,
      comparisons: [],
      warnings: [],
    };
    try {
      fs.rmSync(outDir, { recursive: true, force: true });
      const task: SpriteTask = {
        rel: c.rel,
        abs,
        sha1: await sha1File(abs),
        kind: "object",
        gfxId: c.id,
        mode: "parts",
        outDir,
        cacheDir: paths.cache,
        bytes: fs.statSync(abs).size,
        rootExport: String(c.id),
        flashMasks: true,
      };
      const r = await processParts(task);
      if ("fallback" in r) throw new Error(r.fallback);
      if (!r.ok) throw new Error(r.error);
      report.pieces = r.pieces;
      report.textures = r.textures;
      report.special = r.special;
      report.warnings = r.warnings;
      const b = atlasBytes(outDir);
      report.composedDiskBytes = b.disk;
      report.composedPageBytes = b.pages;
      report.composedTexBytes = b.textures;
      report.comparisons = await compareComposed(
        paths,
        c.id,
        frames,
        c.frames,
        parityTicks(c.frames),
        diffDir,
      );
      const over = report.comparisons.filter(
        (x) => x.mismatch >= MISMATCH_THRESHOLD,
      );
      report.heavier = b.pages >= c.bakedBytes;
      report.ok = (over.length === 0 || report.known) && !report.heavier;
      console.log(
        `[composed] o${c.id} (${c.rel}): ${c.frames} frames, ${r.pieces} piezas, horneado ${fmt(c.bakedBytes)} (páginas ${fmt(c.bakedPageBytes)}, disco ${fmt(c.bakedDiskBytes)}) -> piezas ${fmt(b.pages)} (texturas ${fmt(b.textures)}, disco ${fmt(b.disk)}); paridad ${report.comparisons
          .map((x) => `t${x.tick} ${(x.mismatch * 100).toFixed(2)} %`)
          .join(
            ", ",
          )}${over.length > 0 ? (report.known ? " (firmado)" : " FALLO") : ""}`,
      );
      if (report.heavier) {
        console.log(
          `  o${c.id}: las piezas pesan más que el horneado; se queda horneado`,
        );
      } else if (!report.ok) {
        errors.push(
          `o${c.id}: ${over.map((x) => `t${x.tick} ${(x.mismatch * 100).toFixed(2)} %`).join(", ")} sin firma en sprites/known-issues.json`,
        );
      }
    } catch (e) {
      report.error = e instanceof Error ? e.message : String(e);
      errors.push(`o${c.id}: ${report.error}`);
      fs.rmSync(outDir, { recursive: true, force: true });
    }
    objects.push(report);
  }

  // índice: los que pasan; con `only`, se conservan los demás de la pasada anterior
  const prev = readComposedIndex(paths) ?? [];
  const done = new Set(list.map((c) => c.id));
  const index = [
    ...prev.filter((id) => !done.has(id) && all.some((c) => c.id === id)),
    ...objects.filter((o) => o.ok).map((o) => o.id),
  ].sort((a, b) => a - b);
  fs.writeFileSync(
    path.join(root, COMPOSED_INDEX),
    stableStringify({ objects: index }),
  );
  // carpetas que ya no son candidatas
  if (!wanted) {
    for (const d of fs.readdirSync(root, { withFileTypes: true })) {
      if (d.isDirectory() && !index.includes(Number(d.name))) {
        fs.rmSync(path.join(root, d.name), { recursive: true, force: true });
      }
    }
  }
  ensureDir(paths.build);
  const prevReport = readComposedReport(paths);
  const merged = [
    ...(prevReport?.objects ?? []).filter(
      (o) => !done.has(o.id) && all.some((c) => c.id === o.id),
    ),
    ...objects,
  ].sort((a, b) => a.id - b.id);
  fs.writeFileSync(
    path.join(paths.build, COMPOSED_REPORT),
    `${JSON.stringify({ objects: merged, index }, null, 1)}\n`,
  );
  const sum = (f: (o: ComposedObjectReport) => number) =>
    merged.filter((o) => index.includes(o.id)).reduce((s, o) => s + f(o), 0);
  console.log(
    `tiles-composed: ${index.length}/${all.length} objetos en el índice; los del índice: horneado ${fmt(sum((o) => o.bakedBytes))} de texturas (${fmt(sum((o) => o.bakedPageBytes))} de páginas, ${fmt(sum((o) => o.bakedDiskBytes))} en disco) -> piezas ${fmt(sum((o) => o.composedPageBytes))} de páginas (${fmt(sum((o) => o.composedDiskBytes))} en disco); ${errors.length} errores, ${Math.round((Date.now() - t0) / 1000)} s`,
  );
  for (const e of errors) console.error(`  ${e}`);
  return {
    code: errors.length > 0 ? 1 : 0,
    objects: merged,
    index,
    errors,
  };
}

export function readComposedIndex(paths: PipelinePaths): number[] | null {
  const p = path.join(paths.out, COMPOSED_DIR, COMPOSED_INDEX);
  if (!fs.existsSync(p)) return null;
  return (JSON.parse(fs.readFileSync(p, "utf8")) as { objects: number[] })
    .objects;
}

export function readComposedReport(
  paths: PipelinePaths,
): { objects: ComposedObjectReport[]; index: number[] } | null {
  const p = path.join(paths.build, COMPOSED_REPORT);
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, "utf8")) as {
    objects: ComposedObjectReport[];
    index: number[];
  };
}

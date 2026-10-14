/**
 * Test 9.2 (sprint 10, T1): comparación con el oráculo FFDec. Para cada elemento de la muestra se
 * rasteriza nuestro resultado (la textura publicada o el frame recompuesto desde los atlas) y el
 * SVG de FFDec a la misma escala (2), tras normalizar los trazos finos de FFDec, y se compara con
 * SSIM. Las dos imágenes comparten lienzo y posición del (0,0) del símbolo (suelos, objetos y
 * sprites); iconos y artworks se alinean por la caja de su contenido.
 */
import fs from "node:fs";
import path from "node:path";

import type { Census, CensusFile } from "../census/types";
import type { PipelinePaths } from "../config";
import { rasterize } from "../raster/resvg";
import { loadCensus } from "../shapes/icon-common";
import { composeFrameSvg } from "../sprites/compose-svg";
import { loadSprite } from "../sprites/review";
import { parseSwf } from "../swf/parse";
import { ensureDir } from "../util/fs";
import { exportSymbols } from "../vector/arakne";
import {
  type AtlasFrame,
  cropRaw,
  originOf,
  PageCache,
  readSheet,
} from "./atlas";
import { ffdecRootFrame, ffdecSprites } from "./ffdec";
import {
  expandRootCanvas,
  normalizeFfdecHairlines,
  retargetCanvas,
} from "./ffdec-svg";
import {
  alphaBox,
  diffImage,
  fitTo,
  placeOnCanvas,
  type Raw,
  rawToPng,
  toRaw,
} from "./imaging";
import { type KnownIssue, matchKnown } from "./known";
import type { OracleSample } from "./sample";
import { shiftRgba, ssim, ssimBestShift } from "./ssim";

/** Umbral de SSIM por caso y proporción de la muestra que debe alcanzarlo (A §9.2). */
export const SSIM_THRESHOLD = 0.97;
export const SSIM_PASS_RATE = 0.95;

/**
 * Umbral por categoría (sprint 10, T5, decisión provisional del orquestador). Los sprites se
 * recomponen desde piezas rasterizadas a escala 2 y colocadas con la matriz de cada frame: el
 * remuestreo cuesta unos 0,03-0,04 de SSIM frente al frame vectorial (medido: `ours~arakne`
 * mediana 0,952 en los 279 frames donde arakne y FFDec coinciden, `arakne~ffdec` mediana 0,995), así
 * que su umbral es 0,93. El resto de categorías conserva el 0,97 de A §9.2.
 */
export const CATEGORY_THRESHOLD: Readonly<Record<OracleCategory, number>> = {
  sprite: 0.93,
  ground: SSIM_THRESHOLD,
  object: SSIM_THRESHOLD,
  icon: SSIM_THRESHOLD,
  artwork: SSIM_THRESHOLD,
};

/** Margen (px a escala 2) alrededor de la textura propia en el lienzo común. */
const MARGIN = 24;

export type OracleCategory =
  | "sprite"
  | "ground"
  | "object"
  | "icon"
  | "artwork";

export interface OracleCase {
  category: OracleCategory;
  /** ruta del caso (`sprites/10/staticR/0`, `tiles/o26`, `icons/loader/IconFire.svg`) */
  id: string;
  ssim: number | null;
  /** ventanas 8x8 con contenido que entraron en la media */
  windows: number;
  status: "ok" | "emptyBoth" | "low" | "known" | "error";
  note?: string;
  /** ficheros de revisión (relativos a `BUILD/review/verify`) si el caso está fuera de umbral */
  review?: string[];
}

export interface CategorySummary {
  category: OracleCategory;
  cases: number;
  /** casos con SSIM >= umbral (incluye los vacíos en los dos lados) */
  atOrAbove: number;
  errors: number;
  mean: number;
  median: number;
  p5: number;
  min: number;
}

export interface OracleReport {
  /** umbral de A §9.2 */
  threshold: number;
  /** umbral vigente por categoría (`CATEGORY_THRESHOLD`) */
  thresholds: Readonly<Record<OracleCategory, number>>;
  passRate: number;
  cases: OracleCase[];
  byCategory: CategorySummary[];
  total: number;
  atOrAbove: number;
  /** proporción de la muestra con SSIM >= umbral */
  rate: number;
  /** fuera de umbral que no están en known-issues, más los casos sin comparar */
  unlisted: number;
  /** casos que no se pudieron comparar */
  errors: number;
  /** firmas del 9.2 que ya no cubren ningún caso fuera de umbral (candidatas a borrarse) */
  unusedKnown: string[];
  /** todo lo que queda bajo su umbral está firmado (con su mínimo) y todo se pudo comparar */
  ok: boolean;
  seconds: number;
}

const slug = (id: string): string => id.replace(/[^A-Za-z0-9_.-]+/g, "_");

const errMsg = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).split("\n")[0] as string;

interface Ctx {
  paths: PipelinePaths;
  census: Census;
  known: KnownIssue[];
  reviewDir: string | undefined;
  cases: OracleCase[];
  log: (c: OracleCase) => void;
  nested: "age" | "arakne";
  crossArakne: boolean;
}

/**
 * Estado de un caso medido: `ok` si alcanza el umbral de su categoría; si no, `known` cuando una
 * entrada de `known-issues.json` lo cubre y el caso no baja de su `ssimMin`, y `low` en otro caso.
 */
export function classifyCase(
  measured: Omit<OracleCase, "status" | "review">,
  known: readonly KnownIssue[],
): Omit<OracleCase, "review"> {
  if (measured.ssim === null) return { ...measured, status: "error" };
  if (measured.windows === 0) return { ...measured, status: "emptyBoth" };
  if (measured.ssim >= CATEGORY_THRESHOLD[measured.category]) {
    return { ...measured, status: "ok" };
  }
  const k = matchKnown(known, "9.2", measured.id);
  if (!k) return { ...measured, status: "low" };
  if (k.ssimMin === undefined || measured.ssim >= k.ssimMin) {
    return { ...measured, status: "known" };
  }
  return {
    ...measured,
    status: "low",
    note: `por debajo del mínimo firmado ${k.ssimMin} (${k.ruta})${measured.note ? `; ${measured.note}` : ""}`,
  };
}

async function finish(
  ctx: Ctx,
  measured: Omit<OracleCase, "status" | "review">,
  images: { ours: Raw; ffdec: Raw } | undefined,
): Promise<void> {
  const base = classifyCase(measured, ctx.known);
  const status = base.status;
  const c: OracleCase = { ...base };
  if (
    ctx.reviewDir &&
    images &&
    (status === "low" || status === "known") &&
    base.ssim !== null
  ) {
    const s = slug(base.id);
    ensureDir(ctx.reviewDir);
    const files = [`${s}-ours.png`, `${s}-ffdec.png`, `${s}-diff.png`];
    const [fa, fb, fc] = files as [string, string, string];
    fs.writeFileSync(path.join(ctx.reviewDir, fa), await rawToPng(images.ours));
    fs.writeFileSync(
      path.join(ctx.reviewDir, fb),
      await rawToPng(images.ffdec),
    );
    fs.writeFileSync(
      path.join(ctx.reviewDir, fc),
      await rawToPng(diffImage(images.ours, images.ffdec)),
    );
    c.review = files;
  }
  ctx.cases.push(c);
  ctx.log(c);
}

const failCase = (
  ctx: Ctx,
  category: OracleCategory,
  id: string,
  note: string,
): Promise<void> =>
  finish(ctx, { category, id, ssim: null, windows: 0, note }, undefined);

/** SSIM entre dos imágenes del mismo tamaño. */
function score(a: Raw, b: Raw): { ssim: number; windows: number } {
  const r = ssim(a.data, b.data, a.width, a.height);
  return { ssim: r.mean, windows: r.windows };
}

/** Rasteriza un SVG de FFDec (normalizado) sobre un lienzo y lo ajusta al tamaño en px dado. */
async function renderFfdec(
  svg: string,
  canvas: { width: number; height: number; originX: number; originY: number },
  w: number,
  h: number,
): Promise<Raw> {
  const s = retargetCanvas(normalizeFfdecHairlines(svg, 2), canvas);
  return fitTo(rasterize(s, 2).png, w, h);
}

// ---------------------------------------------------------------------------------------------
// Suelos y objetos

interface SymbolSource {
  rel: string;
  cid: number;
}

/** Fichero y id de carácter de cada símbolo `g<id>` / `o<id>` (duplicados: gana `chosen`). */
function symbolSources(
  paths: PipelinePaths,
  census: Census,
  family: "ground" | "object",
  chosen: Map<string, string>,
): (id: string) => SymbolSource | undefined {
  const files = census.files.filter(
    (f) => f.category === family && f.symbols !== undefined && !f.excluded,
  );
  const exportsOf = new Map<string, Map<string, number>>();
  const index = new Map<string, CensusFile>();
  for (const f of files) {
    for (const id of Object.keys(f.symbols ?? {})) {
      const base = path.posix.basename(f.path);
      if (family === "object" && (chosen.get(id) ?? base) !== base) continue;
      index.set(id, f);
    }
  }
  return (id) => {
    const f = index.get(id);
    if (!f) return undefined;
    let m = exportsOf.get(f.path);
    if (!m) {
      m = parseSwf(fs.readFileSync(path.join(paths.rc, ...f.path.split("/"))), {
        wantActions: false,
      }).exports as Map<string, number>;
      exportsOf.set(f.path, m);
    }
    const cid = m.get(id);
    return cid === undefined ? undefined : { rel: f.path, cid };
  };
}

async function compareTiles(
  ctx: Ctx,
  family: "ground" | "object",
  ids: string[],
): Promise<void> {
  const { paths } = ctx;
  const prefix = family === "ground" ? "g" : "o";
  const tiles = JSON.parse(
    fs.readFileSync(path.join(paths.out, "tiles", "tiles.json"), "utf8"),
  ) as {
    atlases: string[];
    duplicates: { id: string; chosen: string }[];
    ground: Record<string, { tex?: string[] }>;
    object: Record<string, { tex?: string[] }>;
  };
  const frames = new Map<string, AtlasFrame>();
  for (const s of tiles.atlases) {
    for (const f of readSheet(paths.out, s)) frames.set(f.name, f);
  }
  const chosen = new Map(tiles.duplicates.map((d) => [d.id, d.chosen]));
  const source = symbolSources(paths, ctx.census, family, chosen);

  interface Job {
    id: string;
    frame: AtlasFrame;
    src: SymbolSource;
  }
  const jobs: Job[] = [];
  for (const id of ids) {
    const caseId = `tiles/${prefix}${id}`;
    const tex = tiles[family][id]?.tex?.[0];
    const frame = tex ? frames.get(tex) : undefined;
    const src = source(id);
    if (!frame || !src) {
      await failCase(
        ctx,
        family,
        caseId,
        frame ? "sin fichero de origen" : "sin textura publicada",
      );
      continue;
    }
    jobs.push({ id, frame, src });
  }
  // por fichero (una invocación de FFDec cada 100 ids) y por página (una decodificación por página)
  const byFile = new Map<string, Job[]>();
  for (const j of jobs) {
    byFile.set(j.src.rel, [...(byFile.get(j.src.rel) ?? []), j]);
  }
  const svgs = new Map<string, string>();
  for (const [rel, list] of byFile) {
    for (let i = 0; i < list.length; i += 100) {
      const part = list.slice(i, i + 100);
      const got = await ffdecSprites(paths, {
        swf: path.join(paths.rc, ...rel.split("/")),
        ids: part.map((j) => j.src.cid),
        frames: 1,
      });
      for (const j of part) {
        const s = got.get(j.src.cid)?.[0];
        if (s) svgs.set(j.id, s);
      }
    }
  }
  const pages = new PageCache(paths.out);
  jobs.sort((a, b) =>
    a.frame.image < b.frame.image ? -1 : a.frame.image > b.frame.image ? 1 : 0,
  );
  for (const j of jobs) {
    const caseId = `tiles/${prefix}${j.id}`;
    const svg = svgs.get(j.id);
    if (!svg) {
      await failCase(ctx, family, caseId, "FFDec no exportó el símbolo");
      continue;
    }
    try {
      const tex = cropRaw(await pages.raw(j.frame.image), j.frame.frame);
      const [ox, oy] = originOf(j.frame);
      const W = tex.width + 2 * MARGIN;
      const H = tex.height + 2 * MARGIN;
      const ours = await placeOnCanvas(
        await rawToPng(tex),
        W,
        H,
        MARGIN,
        MARGIN,
      );
      const theirs = await renderFfdec(
        svg,
        {
          width: W / 2,
          height: H / 2,
          originX: (MARGIN + ox) / 2,
          originY: (MARGIN + oy) / 2,
        },
        W,
        H,
      );
      await finish(
        ctx,
        { category: family, id: caseId, ...score(ours, theirs) },
        { ours, ffdec: theirs },
      );
    } catch (e) {
      await failCase(ctx, family, caseId, errMsg(e));
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Sprites

/**
 * Diagnóstico de un caso de sprite fuera de umbral: lo mismo dibujado por arakne (`--full-animation`)
 * decide quién discrepa. `ours~arakne` alto y `arakne~ffdec` bajo = FFDec y arakne no coinciden en ese
 * frame (el pipeline sigue a arakne, como el sprint 08); `ours~arakne` bajo = diferencia propia.
 */
async function crossCheck(
  ctx: Ctx,
  swf: string,
  anim: string,
  frame: number,
  canvas: { width: number; height: number; originX: number; originY: number },
  ours: Raw,
  theirs: Raw,
): Promise<string | undefined> {
  const frames = (
    await exportSymbols(
      swf,
      [anim],
      { fullAnimation: true, allowMissing: true },
      path.join(ctx.paths.cache, "arakne"),
    )
  ).get(anim);
  const svg = frames?.[Math.min(frame, (frames?.length ?? 1) - 1)];
  if (!svg) return undefined;
  const ar = await renderFfdec(svg, canvas, ours.width, ours.height);
  return `ours~arakne ${score(ours, ar).ssim.toFixed(3)}, arakne~ffdec ${score(ar, theirs).ssim.toFixed(3)}`;
}

async function compareSprites(
  ctx: Ctx,
  sprites: OracleSample["sprites"],
): Promise<void> {
  const { paths } = ctx;
  for (const item of sprites) {
    const base = `sprites/${item.gfx}`;
    try {
      const l = loadSprite(paths, item.gfx);
      const names = new Set<string>();
      for (const d of Object.values(l.meta.parts)) {
        if ("tex" in d) {
          names.add(d.tex);
          names.add(`${d.tex}m`);
        }
      }
      const lookup = await l.reader.preload(
        [...names].filter((t) => l.reader.has(t)),
      );
      const swf = path.join(paths.rc, "clips", "sprites", `${item.gfx}.swf`);
      const exports = parseSwf(fs.readFileSync(swf), { wantActions: false })
        .exports as Map<string, number>;
      const wanted = item.anims.filter((a) => l.meta.anims[a.name]);
      const ids = wanted
        .map((a) => exports.get(a.name))
        .filter((x): x is number => x !== undefined);
      const frames = Math.max(
        1,
        ...wanted.map((a) => Math.max(...a.frames) + 1),
      );
      const got = await ffdecSprites(paths, { swf, ids, frames });
      for (const a of item.anims) {
        const meta = l.meta.anims[a.name];
        const cid = exports.get(a.name);
        const svgs = cid === undefined ? undefined : got.get(cid);
        for (const f of a.frames) {
          const caseId = `${base}/${a.name}/${f}`;
          const svg = svgs?.[f];
          if (!meta || !svg) {
            await failCase(
              ctx,
              "sprite",
              caseId,
              meta
                ? "FFDec no exportó el frame"
                : "la animación ya no existe en la salida",
            );
            continue;
          }
          try {
            const [x0, x1, y0, y1] = meta.boundsPx;
            const pad = 12;
            const originX = Math.ceil(-x0 + pad);
            const originY = Math.ceil(-y0 + pad);
            const width = Math.ceil(x1 - x0 + 2 * pad + 1);
            const height = Math.ceil(y1 - y0 + 2 * pad + 1);
            const mine = composeFrameSvg(
              l.meta,
              a.name,
              Math.min(f, meta.frames - 1),
              lookup,
              {
                nested: ctx.nested,
                scale: 2,
                canvas: { width, height, originX, originY },
              },
            );
            const ours = await toRaw(rasterize(mine, 2).png);
            const theirs = await renderFfdec(
              svg,
              { width, height, originX, originY },
              ours.width,
              ours.height,
            );
            const sc = score(ours, theirs);
            let note: string | undefined;
            if (ctx.crossArakne && sc.ssim < CATEGORY_THRESHOLD.sprite) {
              note = await crossCheck(
                ctx,
                swf,
                a.name,
                f,
                { width, height, originX, originY },
                ours,
                theirs,
              );
            }
            await finish(
              ctx,
              {
                category: "sprite",
                id: caseId,
                ...sc,
                ...(note ? { note } : {}),
              },
              { ours, ffdec: theirs },
            );
          } catch (e) {
            await failCase(ctx, "sprite", caseId, errMsg(e));
          }
        }
      }
    } catch (e) {
      for (const a of item.anims) {
        for (const f of a.frames) {
          await failCase(ctx, "sprite", `${base}/${a.name}/${f}`, errMsg(e));
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Iconos y artworks: se alinean por la caja del contenido (el (0,0) no importa en un SVG de UI)

interface BoxComparison {
  ours: Raw;
  ffdec: Raw;
  ssim: number;
  windows: number;
  note?: string;
}

/** Desplazamiento máximo (px a escala 2) de la búsqueda de alineación de iconos y artworks. */
const BOX_SHIFT = 3;

/** Alinea por la esquina superior izquierda del contenido (y la mejor alineación cercana) y compara. */
async function compareBoxes(
  oursPng: Buffer,
  theirsPng: Buffer,
): Promise<BoxComparison> {
  const a = await toRaw(oursPng);
  const b = await toRaw(theirsPng);
  const ba = alphaBox(a);
  const bb = alphaBox(b);
  const size = (box: ReturnType<typeof alphaBox>): [number, number] =>
    box ? [box.x1 - box.x0 + 1, box.y1 - box.y0 + 1] : [0, 0];
  const [wa, ha] = size(ba);
  const [wb, hb] = size(bb);
  const W = Math.max(wa, wb, 1) + 2 * 8;
  const H = Math.max(ha, hb, 1) + 2 * 8;
  const put = async (
    r: Raw,
    box: ReturnType<typeof alphaBox>,
  ): Promise<Raw> => {
    if (!box) return { data: Buffer.alloc(W * H * 4), width: W, height: H };
    const crop = cropRaw(r, {
      x: box.x0,
      y: box.y0,
      w: box.x1 - box.x0 + 1,
      h: box.y1 - box.y0 + 1,
    });
    return placeOnCanvas(await rawToPng(crop), W, H, 8, 8);
  };
  const ours = await put(a, ba);
  const placed = await put(b, bb);
  // la caja de contenido puede moverse por un píxel semitransparente de un borde: se busca la mejor
  // alineación a +-BOX_SHIFT px (sprint 10, T5)
  const best = ssimBestShift(ours.data, placed.data, W, H, BOX_SHIFT);
  const ffdec: Raw =
    best.dx === 0 && best.dy === 0
      ? placed
      : {
          data: Buffer.from(shiftRgba(placed.data, W, H, best.dx, best.dy)),
          width: W,
          height: H,
        };
  const out: BoxComparison = {
    ours,
    ffdec,
    ssim: best.mean,
    windows: best.windows,
  };
  if (ba && bb && (Math.abs(wa - wb) > 2 || Math.abs(ha - hb) > 2)) {
    out.note = `cajas de contenido ${wa}x${ha} frente a ${wb}x${hb} px`;
  } else if (!ba !== !bb) {
    out.note = ba ? "FFDec no dibuja nada" : "nuestra salida no dibuja nada";
  }
  return out;
}

/** SVG de FFDec de un icono: `loader`, efectos y estados por export; el resto, frame 1 de su SWF. */
async function ffdecIconSvg(
  ctx: Ctx,
  rel: string,
  exportCache: Map<string, Map<string, number>>,
): Promise<string | undefined> {
  const { paths } = ctx;
  const bySymbol = async (
    swfRel: string,
    name: string,
  ): Promise<string | undefined> => {
    const swf = path.join(paths.rc, ...swfRel.split("/"));
    let m = exportCache.get(swfRel);
    if (!m) {
      m = parseSwf(fs.readFileSync(swf), { wantActions: false }).exports as Map<
        string,
        number
      >;
      exportCache.set(swfRel, m);
    }
    const cid = m.get(name);
    if (cid === undefined) return undefined;
    return (await ffdecSprites(paths, { swf, ids: [cid], frames: 1 })).get(
      cid,
    )?.[0];
  };
  let m = /^icons\/loader\/(.+)\.svg$/.exec(rel);
  if (m) return bySymbol("loader.swf", m[1] as string);
  m = /^icons\/effects\/(\d+)\.svg$/.exec(rel);
  if (m) return bySymbol("clips/effectsicons.swf", `Icon_${m[1]}`);
  m = /^icons\/states\/(\d+)\.svg$/.exec(rel);
  if (m) return bySymbol("clips/statesicons.swf", `State_${m[1]}`);
  m = /^icons\/(.+)\.svg$/.exec(rel);
  if (m) {
    return ffdecRootFrame(paths, path.join(paths.rc, "clips", `${m[1]}.swf`));
  }
  return undefined;
}

async function compareIcons(ctx: Ctx, list: string[]): Promise<void> {
  const exportCache = new Map<string, Map<string, number>>();
  for (const rel of list) {
    try {
      const svg = await ffdecIconSvg(ctx, rel, exportCache);
      if (!svg) {
        await failCase(ctx, "icon", rel, "FFDec no exportó el símbolo");
        continue;
      }
      const mine = fs.readFileSync(
        path.join(ctx.paths.out, ...rel.split("/")),
        "utf8",
      );
      // los SVG de fotograma raíz salen recortados al escenario: se amplía el lienzo
      const isRoot = !/^icons\/(loader|effects|states)\//.test(rel);
      const theirs = normalizeFfdecHairlines(svg, 2);
      const r = await compareBoxes(
        rasterize(mine, 2).png,
        rasterize(isRoot ? expandRootCanvas(theirs, 600) : theirs, 2).png,
      );
      await finish(
        ctx,
        {
          category: "icon",
          id: rel,
          ssim: r.ssim,
          windows: r.windows,
          ...(r.note ? { note: r.note } : {}),
        },
        { ours: r.ours, ffdec: r.ffdec },
      );
    } catch (e) {
      await failCase(ctx, "icon", rel, errMsg(e));
    }
  }
}

async function compareArtworks(ctx: Ctx, list: string[]): Promise<void> {
  for (const rel of list) {
    try {
      const m = /^artworks\/(.+)\.webp$/.exec(rel);
      const svg = m
        ? await ffdecRootFrame(
            ctx.paths,
            path.join(ctx.paths.rc, "clips", "artworks", `${m[1]}.swf`),
          )
        : undefined;
      if (!svg) {
        await failCase(ctx, "artwork", rel, "FFDec no exportó el artwork");
        continue;
      }
      const ours = await rawToPng(
        await toRaw(path.join(ctx.paths.out, ...rel.split("/"))),
      );
      const r = await compareBoxes(
        ours,
        rasterize(expandRootCanvas(normalizeFfdecHairlines(svg, 2), 600), 2)
          .png,
      );
      await finish(
        ctx,
        {
          category: "artwork",
          id: rel,
          ssim: r.ssim,
          windows: r.windows,
          ...(r.note ? { note: r.note } : {}),
        },
        { ours: r.ours, ffdec: r.ffdec },
      );
    } catch (e) {
      await failCase(ctx, "artwork", rel, errMsg(e));
    }
  }
}

// ---------------------------------------------------------------------------------------------

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const i = Math.min(
    sorted.length - 1,
    Math.max(0, Math.floor(q * (sorted.length - 1))),
  );
  return sorted[i] as number;
}

export function summarize(cases: OracleCase[]): CategorySummary[] {
  const cats: OracleCategory[] = [
    "sprite",
    "ground",
    "object",
    "icon",
    "artwork",
  ];
  const out: CategorySummary[] = [];
  for (const category of cats) {
    const cs = cases.filter((c) => c.category === category);
    if (cs.length === 0) continue;
    const scores = cs
      .filter((c) => c.ssim !== null)
      .map((c) => c.ssim as number)
      .sort((a, b) => a - b);
    out.push({
      category,
      cases: cs.length,
      atOrAbove: cs.filter((c) => c.status === "ok" || c.status === "emptyBoth")
        .length,
      errors: cs.filter((c) => c.status === "error").length,
      mean: scores.length
        ? scores.reduce((a, b) => a + b, 0) / scores.length
        : 0,
      median: quantile(scores, 0.5),
      p5: quantile(scores, 0.05),
      min: scores[0] ?? 0,
    });
  }
  return out;
}

export interface OracleOpts {
  known: KnownIssue[];
  /** directorio de los pares de imágenes fuera de umbral */
  reviewDir?: string;
  /** solo estas categorías (pruebas) */
  only?: OracleCategory[];
  /** como mucho N elementos de cada categoría (pruebas) */
  limit?: number;
  log?: (c: OracleCase) => void;
  /** modelo de los frames de las sublíneas al recomponer (por defecto `age`, el del runtime) */
  nested?: "age" | "arakne";
  /** en los sprites fuera de umbral, mide también ours~arakne y arakne~ffdec (diagnóstico) */
  crossArakne?: boolean;
}

export async function runOracle(
  paths: PipelinePaths,
  sample: OracleSample,
  opts: OracleOpts,
): Promise<OracleReport> {
  const t0 = Date.now();
  const ctx: Ctx = {
    paths,
    census: loadCensus(paths),
    known: opts.known,
    reviewDir: opts.reviewDir,
    cases: [],
    log: opts.log ?? (() => {}),
    nested: opts.nested ?? "age",
    crossArakne: opts.crossArakne ?? false,
  };
  const want = (c: OracleCategory): boolean =>
    !opts.only || opts.only.includes(c);
  const cut = <T>(xs: T[]): T[] =>
    opts.limit === undefined ? xs : xs.slice(0, opts.limit);
  if (want("ground")) await compareTiles(ctx, "ground", cut(sample.ground));
  if (want("object")) await compareTiles(ctx, "object", cut(sample.object));
  if (want("sprite")) await compareSprites(ctx, cut(sample.sprites));
  if (want("icon")) await compareIcons(ctx, cut(sample.icons));
  if (want("artwork")) await compareArtworks(ctx, cut(sample.artworks));
  const cases = ctx.cases;
  const total = cases.length;
  const atOrAbove = cases.filter(
    (c) => c.status === "ok" || c.status === "emptyBoth",
  ).length;
  const unlisted = cases.filter(
    (c) => c.status === "low" || c.status === "error",
  ).length;
  const rate = total === 0 ? 0 : atOrAbove / total;
  return {
    threshold: SSIM_THRESHOLD,
    thresholds: CATEGORY_THRESHOLD,
    passRate: SSIM_PASS_RATE,
    cases,
    byCategory: summarize(cases),
    total,
    atOrAbove,
    rate,
    unlisted,
    errors: cases.filter((c) => c.status === "error").length,
    unusedKnown: opts.known
      .filter(
        (k) =>
          k.test === "9.2" &&
          !cases.some(
            (c) =>
              (c.status === "known" || c.status === "low") &&
              matchKnown([k], "9.2", c.id) !== undefined,
          ),
      )
      .map((k) => k.ruta),
    // criterio vigente (T5): nada fuera de umbral sin firmar y todo comparado; `rate` es informativo
    ok: unlisted === 0,
    seconds: Math.round((Date.now() - t0) / 1000),
  };
}

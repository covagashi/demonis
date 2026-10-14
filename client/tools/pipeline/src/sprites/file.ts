/**
 * Procesa un fichero SWF de sprites (actor, criatura, aura o jinete) y escribe su carpeta de
 * salida: `meta.json.gz` y los atlas. Lo ejecutan los workers de la etapa `sprites` (T7).
 *
 * Política de modo (revisión T8, decisión provisional del orquestador): todo fichero sale en modo
 * piezas salvo que el censo no exija piezas y (a) el modo piezas pierda filtros de colocación fuera
 * de piezas inertes (`filterIgnored`), (b) necesite más de `MAX_PREFERRED_PIECES` texturas (formas
 * morph con miles de ratios, `2519.swf`: 16.488), (c) tenga piezas que arakne no exporta por
 * separado o (d) piezas de más de 4.096 px; entonces sale horneado con el aviso `bakedFallback`. Medido: el horneado de los 801 ficheros que el censo marca `baked` ocupaba
 * 2,3 GB de atlas; en piezas, por ejemplo, los 1,6 MB de atlas de `1123.swf` pasan a 20 KB.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

import sharp from "sharp";

import type { AtlasInput } from "../atlas/pack";
import { WEBP_SPRITES } from "../atlas/webp";
import { writeAtlas } from "../shapes/atlas-build";
import { parseSwf } from "../swf/parse";
import { ensureDir } from "../util/fs";
import { exportSymbols } from "../vector/arakne";
import { type BakeInput, bakeFile } from "./baked";
import { fillBitmapPieces } from "./bitmap-pieces";
import { buildAnim, buildSub, subIds } from "./build";
import { spritesCacheTag } from "./cache";
import { listAnimExports } from "./flatten";
import { encodeSpriteMetaFile, packSpriteMeta } from "./packed";
import {
  buildTrack,
  newPartsCtx,
  type PartsCtx,
  publicEvents,
  trackBounds,
} from "./parts";
import {
  exportPieceTextures,
  type PieceTexture,
  piecesCacheTag,
  textureFromSvg,
  whiteMask,
} from "./pieces";
import { exportHiResPieces, pieceMaxScales, resForScale } from "./pieces-res";
import { type SimTimeline, simTimelineOf } from "./playback";
import { clipActionReasons } from "./reach";
import { validateSpriteMeta } from "./schema";
import {
  type AnimExport,
  type BakedSpriteMeta,
  type Bounds,
  DIR_ORDER,
  type DirLetter,
  type PartsAnim,
  type PartsSpriteMeta,
  type PartsTimeline,
  PLAY_FPS,
  ROOT_ANIM,
  SPECIAL_REASONS,
  SPRITE_META_FILE,
  SPRITE_META_SCHEMA,
  type SpecialReason,
  type SpriteKind,
  type SpriteMeta,
  type SpriteMode,
  type SpriteWarning,
} from "./types";

export interface SpriteTask {
  /** ruta relativa a RC (`clips/sprites/10.swf`) */
  rel: string;
  abs: string;
  sha1: string;
  kind: SpriteKind;
  gfxId: number;
  mode: SpriteMode;
  /** carpeta de salida de este sprite */
  outDir: string;
  /** `.pipeline-cache` */
  cacheDir: string;
  /** tamaño del SWF (para ordenar el trabajo) */
  bytes: number;
  /**
   * El censo lo marca `baked` pero se intenta en piezas (política de la revisión T8): solo se
   * hornea si el modo piezas ignoraría filtros de colocación.
   */
  preferParts?: boolean;
  /**
   * Publica solo este export, como la animación `_root` y sin `dirs` (objetos de mapa compuestos
   * por piezas, `tiles-composed`, sprint 13 T9). Los motivos `special` de las acciones de clip
   * se cuentan entonces solo en lo que alcanza el export, no en toda la librería.
   */
  rootExport?: string;
  /**
   * Máscaras como las de Flash: las piezas que solo se usan como `clip` publican solo sus rellenos,
   * opacos (Flash ignora trazos, alfa y colores en una máscara; `o1542` usa una con relleno al 4 %
   * y trazos grises). Solo `tiles-composed` (sprint 13 T9); en sprites, backlog.
   */
  flashMasks?: boolean;
}

export type SpriteFileResult =
  | {
      ok: true;
      rel: string;
      kind: SpriteKind;
      mode: SpriteMode;
      anims: number;
      parts: number;
      pieces: number;
      textures: number;
      /** ticks/frames grabados (modo horneado) o frames de pista (modo piezas) */
      frames: number;
      atlasBytes: number;
      /** bytes de `meta.json.gz` en disco */
      metaBytes: number;
      /** bytes del JSON empaquetado sin comprimir */
      metaJsonBytes: number;
      special: boolean;
      warnings: SpriteWarning[];
      errors: string[];
      seconds: number;
    }
  | { ok: false; rel: string; error: string };

/** `dirs` del meta: clave del export sin la letra de dirección -> letras en orden SRFLB. */
export function dirsOf(exps: readonly AnimExport[]): Record<string, string> {
  const m = new Map<string, Set<DirLetter>>();
  for (const e of exps) {
    const s = m.get(e.dirsKey) ?? new Set<DirLetter>();
    s.add(e.dir);
    m.set(e.dirsKey, s);
  }
  const out: Record<string, string> = {};
  for (const [k, set] of [...m].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    out[k] = DIR_ORDER.filter((l) => set.has(l)).join("");
  }
  return out;
}

/** Nombres de animación publicados (sin colisión de mayúsculas) y avisos de lo ignorado. */
export function animJobs(
  swf: ReturnType<typeof parseSwf>,
  rel: string,
  warnings: SpriteWarning[],
): { name: string; exp: AnimExport | null }[] {
  if (swf.exports.size === 0) return [{ name: ROOT_ANIM, exp: null }];
  const exps = listAnimExports(swf);
  const seen = new Map<string, string>();
  const jobs: { name: string; exp: AnimExport | null }[] = [];
  for (const e of exps) {
    const prev = seen.get(e.name.toLowerCase());
    if (prev !== undefined) {
      warnings.push({
        code: "caseCollision",
        file: rel,
        detail: `${e.name} y ${prev} solo difieren en mayúsculas`,
      });
      continue;
    }
    seen.set(e.name.toLowerCase(), e.name);
    jobs.push({ name: e.name, exp: e });
  }
  const animNames = new Set(exps.map((e) => e.name));
  const ignored = [...swf.exports.keys()].filter((n) => !animNames.has(n));
  if (ignored.length > 0) {
    warnings.push({
      code: "ignoredExport",
      file: rel,
      detail: `${ignored.length}: ${ignored.slice(0, 40).join(", ")}${ignored.length > 40 ? ", ..." : ""}`,
    });
  }
  return jobs;
}

function dirSize(dir: string, re: RegExp): number {
  let n = 0;
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    if (re.test(f)) n += fs.statSync(path.join(dir, f)).size;
  }
  return n;
}

const ATLAS_TAG_PARTS = "pieces";

async function emptyTexture(): Promise<Omit<PieceTexture, "name">> {
  return { ...(await textureFromSvg(undefined)) };
}

/** Mayor lado de textura que cabe en una página con separación y extrusión. */
const MAX_TEXTURE = 4096 - 2 - 2;

async function writeSpriteAtlas(
  task: SpriteTask,
  textures: ReadonlyMap<string, PieceTexture & { res?: number }>,
  warnings: SpriteWarning[],
): Promise<string[]> {
  if (textures.size === 0) return [];
  const inputs: AtlasInput[] = [];
  for (const t0 of textures.values()) {
    let t = t0;
    if (t.width > MAX_TEXTURE || t.height > MAX_TEXTURE) {
      // no cabe en una página de 4.096 px: se publica un hueco transparente y se avisa
      warnings.push({
        code: "oversizedTexture",
        file: task.rel,
        detail: `${t.name} (${t.width}x${t.height} px a escala 2)`,
      });
      t = { ...(await emptyTexture()), name: t.name };
    }
    inputs.push({
      name: t.name,
      png: t.png,
      width: t.width,
      height: t.height,
      anchor: t.empty
        ? { x: 0, y: 0 }
        : {
            x: (2 * (t.res ?? 1) * t.origin[0]) / t.width,
            y: (2 * (t.res ?? 1) * t.origin[1]) / t.height,
          },
    });
  }
  const r = await writeAtlas({
    outDir: task.outDir,
    baseName: "atlas",
    inputs,
    webp: WEBP_SPRITES,
    cacheDir: path.join(task.cacheDir, "sprites-atlas", task.kind),
    tag: `${spritesCacheTag()}-${ATLAS_TAG_PARTS}`,
  });
  return r.sheets;
}

function specialFlags(reasons: Set<SpecialReason>): {
  special: boolean;
  specialReasons?: SpecialReason[];
} {
  if (reasons.size === 0) return { special: false };
  return {
    special: true,
    specialReasons: SPECIAL_REASONS.filter((r) => reasons.has(r)),
  };
}

/** Piezas que cuelgan (recursivamente) de las sublíneas con zona heredada necesitan máscara. */
function maskUnderZonedSubs(
  ctx: PartsCtx,
  tracks: Map<number, PartsTimeline["track"]>,
  zonedSubs: Set<number>,
): void {
  const seen = new Set<number>();
  const visit = (id: number): void => {
    if (seen.has(id)) return;
    seen.add(id);
    for (const fr of tracks.get(id) ?? []) {
      for (const pl of fr) {
        if ("sub" in pl) visit(Number(pl.sub));
        else {
          const def = ctx.parts.get(pl.part);
          if (def && "tex" in def) {
            const req = ctx.pieces.get(def.tex);
            if (req) req.mask = true;
          }
        }
      }
    }
  };
  for (const id of zonedSubs) visit(id);
}

/**
 * La caché de piezas guarda la textura pero no el motivo por el que arakne no la dibujó: sin esto,
 * la segunda pasada convierte `arakneEmpty` en `emptyPiece` y la política de modo cambia según el
 * estado de la caché (revisión T8). Se guarda aparte, junto a la caché, en `_errors.json`.
 */
function persistPieceErrors(task: SpriteTask, errs: Map<string, string>): void {
  const file = path.join(
    task.cacheDir,
    "sprites-pieces",
    piecesCacheTag(),
    task.sha1,
    "_errors.json",
  );
  const stored = fs.existsSync(file)
    ? (JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, string>)
    : {};
  for (const [k, v] of Object.entries(stored)) if (!errs.has(k)) errs.set(k, v);
  const merged = Object.fromEntries(
    [...errs].sort((a, b) => (a[0] < b[0] ? -1 : 1)),
  );
  if (Object.keys(merged).length > Object.keys(stored).length) {
    ensureDir(path.dirname(file));
    fs.writeFileSync(file, JSON.stringify(merged));
  }
}

/**
 * SVG de una forma tal como enmascara Flash: solo los rellenos y opacos (Flash ignora en una máscara
 * los trazos, el alfa y los colores; `o1542` usa una con relleno al 4 % y trazos grises).
 */
export function flashMaskSvg(svg: string): string {
  return svg
    .replace(/\bstroke="[^"]*"/g, 'stroke="none"')
    .replace(/\b(fill-opacity|stop-opacity)="[^"]*"/g, '$1="1"')
    .replace(/(\s)opacity="[^"]*"/g, '$1opacity="1"');
}

/**
 * Texturas de las piezas que solo aparecen como máscara (`clip`), rehechas con `flashMaskSvg`
 * (las de `res` > 1 o sin SVG: alfa a 0 o 255).
 */
async function flashClipMasks(
  task: SpriteTask,
  requests: readonly { tex: string; charId: number; ratio?: number }[],
  tracks: readonly PartsTimeline["track"][],
  parts: PartsCtx["parts"],
  textures: Map<string, PieceTexture & { res?: number }>,
): Promise<void> {
  const asClip = new Set<string>();
  const asPiece = new Set<string>();
  for (const track of tracks) {
    for (const fr of track) {
      for (const pl of fr) {
        if (!("part" in pl)) continue;
        const def = parts.get(pl.part);
        if (!def || !("tex" in def)) continue;
        (pl.clip !== undefined ? asClip : asPiece).add(def.tex);
      }
    }
  }
  for (const tex of [...asClip].sort()) {
    const t = textures.get(tex);
    if (asPiece.has(tex) || !t || t.empty) continue;
    const req = requests.find((r) => r.tex === tex);
    if (req && (t.res ?? 1) === 1) {
      const svgs = await exportSymbols(
        task.abs,
        [String(req.charId)],
        {
          by: "character",
          allowMissing: true,
          ...(req.ratio !== undefined ? { frames: [req.ratio + 1] } : {}),
        },
        path.join(task.cacheDir, "arakne"),
      );
      const svg = svgs.get(String(req.charId))?.[0];
      if (svg !== undefined) {
        const m = await textureFromSvg(flashMaskSvg(svg));
        if (!m.empty) {
          textures.set(tex, { ...t, ...m, name: tex });
          continue;
        }
      }
    }
    const { data, info } = await sharp(t.png)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    for (let i = 3; i < data.length; i += 4) {
      if ((data[i] as number) > 0) data[i] = 255;
    }
    const png = await sharp(data, {
      raw: { width: info.width, height: info.height, channels: 4 },
    })
      .png({ compressionLevel: 6 })
      .toBuffer();
    textures.set(tex, { ...t, png });
  }
}

/** Más texturas de pieza que esto y el fichero no exige piezas: se hornea (revisión T8). */
export const MAX_PREFERRED_PIECES = 1000;

export async function processParts(
  task: SpriteTask,
  opts: { preferBaked?: boolean } = {},
): Promise<SpriteFileResult | { fallback: string }> {
  const t0 = Date.now();
  const swf = parseSwf(fs.readFileSync(task.abs));
  const warnings: SpriteWarning[] = [];
  const reasons = new Set<SpecialReason>();
  const jobs =
    task.rootExport !== undefined
      ? [{ name: task.rootExport, exp: null, key: ROOT_ANIM }]
      : animJobs(swf, task.rel, warnings).map((j) => ({ ...j, key: j.name }));
  const ctx = newPartsCtx(task.rel);
  const animParts = new Map<
    string,
    Omit<PartsAnim, "boundsPx"> & { sub: number[] }
  >();
  const subTracks = new Map<number, PartsTimeline["track"]>();
  const subMeta = new Map<number, Omit<PartsTimeline, "boundsPx">>();
  const pending: number[] = [];
  /** líneas de tiempo de los exports publicados (para los motivos de acciones de clip) */
  const exportIds: number[] = [];
  const zonedSubs = new Set<number>();
  const noteZoned = (track: PartsTimeline["track"]): void => {
    for (const fr of track) {
      for (const pl of fr)
        if ("sub" in pl && pl.zone !== undefined) zonedSubs.add(Number(pl.sub));
    }
  };

  for (const j of jobs) {
    const a = buildAnim(swf, task.rel, j.name, j.exp);
    warnings.push(...a.analysis.warnings, ...a.annotations.warnings);
    for (const r of a.analysis.specialReasons) reasons.add(r);
    for (const r of a.annotations.specialReasons) reasons.add(r);
    const track = buildTrack(a, ctx, j.key);
    if (a.wrapFilters) {
      ctx.warnings.push({
        code: "filterIgnored",
        file: task.rel,
        anim: j.key,
        detail: "filtros o mezcla en el envoltorio del export",
      });
    }
    noteZoned(track);
    animParts.set(j.key, {
      frames: a.analysis.frames,
      deadFrames: a.analysis.deadFrames,
      loops: a.analysis.loops,
      next: a.analysis.next,
      events: publicEvents(a.analysis.events),
      track,
      sub: [...subIds(a.flat)],
    });
    for (const id of subIds(a.flat)) pending.push(id);
    exportIds.push(a.flat.timelineId);
  }
  while (pending.length > 0) {
    const id = pending.pop() as number;
    if (subMeta.has(id)) continue;
    const s = buildSub(swf, task.rel, id);
    warnings.push(...s.analysis.warnings, ...s.annotations.warnings);
    for (const r of s.analysis.specialReasons) reasons.add(r);
    for (const r of s.annotations.specialReasons) reasons.add(r);
    const track = buildTrack(s, ctx, `sub${id}`);
    noteZoned(track);
    subTracks.set(id, track);
    subMeta.set(id, {
      frames: s.analysis.frames,
      deadFrames: s.analysis.deadFrames,
      loops: s.analysis.loops,
      events: publicEvents(s.analysis.events),
      track,
    });
    for (const sid of subIds(s.flat)) pending.push(sid);
  }
  const reached = new Set([...subMeta.keys(), ...exportIds]);
  for (const r of clipActionReasons(
    swf,
    task.rootExport !== undefined ? reached : undefined,
  ))
    reasons.add(r);
  // con `preferBaked`, se hornea lo que en piezas perdería filtros o pesaría más
  if (opts.preferBaked) {
    if (ctx.warnings.some((w) => w.code === "filterIgnored")) {
      return { fallback: "el modo piezas ignoraría filtros de colocación" };
    }
    if (ctx.pieces.size > MAX_PREFERRED_PIECES) {
      return {
        fallback: `${ctx.pieces.size} texturas de pieza (más de ${MAX_PREFERRED_PIECES})`,
      };
    }
  }
  maskUnderZonedSubs(ctx, subTracks, zonedSubs);

  // texturas
  const errs = new Map<string, string>();
  const requests = [...ctx.pieces.values()].sort((a, b) =>
    a.tex < b.tex ? -1 : 1,
  );
  const list = await exportPieceTextures(
    task.abs,
    task.sha1,
    requests,
    task.cacheDir,
    errs,
  );
  // formas rellenas solo de bitmap que arakne deja vacías (sprint 10, T5)
  await fillBitmapPieces(swf, list, requests);
  persistPieceErrors(task, errs);
  if (opts.preferBaked) {
    // piezas que arakne no puede dibujar por separado o que no caben en una página de atlas: el
    // horneado (tick.php con Errors::NONE, frame entero a su escala) no pierde nada
    if (errs.size > 0) {
      return { fallback: `${errs.size} piezas que arakne no exporta` };
    }
    const big = list.filter(
      (t) => t.width > MAX_TEXTURE || t.height > MAX_TEXTURE,
    ).length;
    if (big > 0) {
      return { fallback: `${big} texturas de pieza de más de 4.096 px` };
    }
  }
  const textures = new Map<string, PieceTexture & { res?: number }>(
    list.map((t) => [t.name, t]),
  );
  // resolución por pieza: las que una colocación amplía se rasterizan más grandes (pieces-res.ts)
  const scales = pieceMaxScales(
    [...animParts.values()].map((a) => a.track),
    new Map([...subTracks].map(([id, tr]) => [String(id), tr])),
    ctx.parts,
  );
  const hiReq = requests.flatMap((r) => {
    const res = resForScale(scales.get(r.tex) ?? 0);
    const base = textures.get(r.tex);
    return res > 1 && base && !base.empty ? [{ ...r, res }] : [];
  });
  const hi = await exportHiResPieces(
    task.abs,
    task.sha1,
    hiReq,
    task.cacheDir,
    MAX_TEXTURE,
  );
  for (const [tex, t] of hi) {
    textures.set(tex, { name: tex, ...t });
    if (textures.has(`${tex}m`)) {
      textures.set(`${tex}m`, {
        name: `${tex}m`,
        ...t,
        png: await whiteMask(t.png),
      });
    }
  }
  for (const [key, def] of ctx.parts) {
    const r = "tex" in def ? hi.get(def.tex)?.res : undefined;
    if (r !== undefined) ctx.parts.set(key, { ...def, res: r });
  }
  /** textura vista en px de Flash a escala 2 (lo que espera `trackBounds`) */
  const texAt2 = (name: string): PieceTexture | undefined => {
    const t = textures.get(name);
    if (!t?.res) return t;
    return { ...t, width: t.width / t.res, height: t.height / t.res };
  };
  for (const t of list) {
    if (t.empty && !t.name.endsWith("m")) {
      const why = errs.get(t.name);
      warnings.push({
        code: why !== undefined ? "arakneEmpty" : "emptyPiece",
        file: task.rel,
        detail: `${t.name}${why !== undefined ? `: ${why.replace(/[A-Za-z]:[\\/][^\s|]*/g, "<ruta>").slice(0, 160)}` : ""}`,
      });
    }
  }

  // límites: primero las sublíneas (por orden de dependencias), luego las animaciones
  const subBounds = new Map<number, Bounds>();
  const boundsOfSub = (id: string): Bounds => {
    const n = Number(id);
    const hit = subBounds.get(n);
    if (hit) return hit;
    subBounds.set(n, [0, 0, 0, 0]); // corta ciclos
    const tl = subMeta.get(n);
    const b = tl
      ? trackBounds(tl.track, ctx.parts, texAt2, boundsOfSub)
      : ([0, 0, 0, 0] as Bounds);
    subBounds.set(n, b);
    return b;
  };
  const subs: PartsSpriteMeta["subs"] = {};
  for (const [id, tl] of [...subMeta].sort((a, b) => a[0] - b[0])) {
    subs[String(id)] = { ...tl, boundsPx: boundsOfSub(String(id)) };
  }
  const anims: PartsSpriteMeta["anims"] = {};
  let frames = 0;
  for (const [name, a] of animParts) {
    const { sub: _sub, ...rest } = a;
    anims[name] = {
      ...rest,
      boundsPx: trackBounds(a.track, ctx.parts, texAt2, boundsOfSub),
    };
    frames += a.frames;
  }
  if (task.flashMasks) {
    await flashClipMasks(
      task,
      requests,
      [...[...animParts.values()].map((a) => a.track), ...subTracks.values()],
      ctx.parts,
      textures,
    );
  }
  const sheets = await writeSpriteAtlas(task, textures, warnings);

  const meta: PartsSpriteMeta = {
    schema: SPRITE_META_SCHEMA,
    gfxId: task.gfxId,
    kind: task.kind,
    sourceSha1: task.sha1,
    authorFps: swf.fps,
    playFps: PLAY_FPS,
    mode: "parts",
    ...specialFlags(reasons),
    atlases: sheets,
    parts: Object.fromEntries(
      [...ctx.parts].sort((a, b) => (a[0] < b[0] ? -1 : 1)),
    ),
    subs,
    anims,
    dirs: dirsOf(jobs.flatMap((j) => (j.exp ? [j.exp] : []))),
  };
  warnings.push(...ctx.warnings);
  return finish(task, meta, textures.size, frames, warnings, [], t0);
}

async function finish(
  task: SpriteTask,
  meta: SpriteMeta,
  textures: number,
  frames: number,
  warnings: SpriteWarning[],
  errors: string[],
  t0: number,
): Promise<SpriteFileResult> {
  const file = packSpriteMeta(meta);
  const enc = encodeSpriteMetaFile(file);
  // se valida lo que se escribe (JSON de ida y vuelta, como lo leerá el runtime)
  const v = validateSpriteMeta(
    JSON.parse(zlib.gunzipSync(enc.gz).toString("utf8")),
  );
  if (!v.ok) {
    return {
      ok: false,
      rel: task.rel,
      error: `meta inválido: ${v.errors.slice(0, 6).join("; ")}`,
    };
  }
  ensureDir(task.outDir);
  fs.writeFileSync(path.join(task.outDir, SPRITE_META_FILE), enc.gz);
  // formato anterior (schema 1, sin comprimir)
  fs.rmSync(path.join(task.outDir, "meta.json"), { force: true });
  return {
    ok: true,
    rel: task.rel,
    kind: task.kind,
    mode: meta.mode,
    anims: Object.keys(meta.anims).length,
    parts: Object.keys(meta.parts).length,
    pieces:
      meta.mode === "parts"
        ? Object.values(meta.parts).filter((p) => "tex" in p).length
        : 0,
    textures,
    frames,
    atlasBytes: dirSize(task.outDir, /^atlas-\d+\.(webp|json)$/),
    metaBytes: enc.gz.length,
    metaJsonBytes: enc.jsonBytes,
    special: meta.special,
    warnings: dedupeWarnings(warnings),
    errors,
    seconds: Math.round((Date.now() - t0) / 100) / 10,
  };
}

function dedupeWarnings(ws: SpriteWarning[]): SpriteWarning[] {
  const seen = new Set<string>();
  const out: SpriteWarning[] = [];
  for (const w of ws) {
    const k = `${w.code}|${w.anim ?? ""}|${w.detail}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(w);
  }
  return out;
}

export async function processBaked(
  task: SpriteTask,
  fallback?: string,
): Promise<SpriteFileResult> {
  const t0 = Date.now();
  const swf = parseSwf(fs.readFileSync(task.abs));
  const warnings: SpriteWarning[] = [];
  const reasons = new Set<SpecialReason>();
  const jobs = animJobs(swf, task.rel, warnings);
  const subSims = new Map<number, SimTimeline>();
  const inputs: BakeInput[] = [];
  const pending: number[] = [];
  for (const j of jobs) {
    const a = buildAnim(swf, task.rel, j.name, j.exp);
    warnings.push(...a.analysis.warnings, ...a.annotations.warnings);
    for (const r of a.analysis.specialReasons) reasons.add(r);
    for (const r of a.annotations.specialReasons) reasons.add(r);
    inputs.push({
      name: j.name,
      sim: simTimelineOf(a),
      wrapPath: a.wrapPath,
      exportId: a.exportId,
    });
    for (const id of subIds(a.flat)) pending.push(id);
  }
  while (pending.length > 0) {
    const id = pending.pop() as number;
    if (subSims.has(id)) continue;
    const s = buildSub(swf, task.rel, id);
    warnings.push(...s.analysis.warnings, ...s.annotations.warnings);
    for (const r of s.analysis.specialReasons) reasons.add(r);
    for (const r of s.annotations.specialReasons) reasons.add(r);
    subSims.set(id, simTimelineOf(s));
    for (const sid of subIds(s.flat)) pending.push(sid);
  }
  for (const r of clipActionReasons(swf)) reasons.add(r);

  const baked = await bakeFile(task.abs, task.sha1, task.rel, inputs, subSims, {
    cacheDir: task.cacheDir,
  });
  warnings.push(...baked.warnings);
  const sheets = await writeSpriteAtlas(task, baked.textures, warnings);
  const anims: BakedSpriteMeta["anims"] = {};
  let frames = 0;
  for (const [name, a] of baked.anims) {
    anims[name] = a;
    frames += a.frames;
  }
  const meta: BakedSpriteMeta = {
    schema: SPRITE_META_SCHEMA,
    gfxId: task.gfxId,
    kind: task.kind,
    sourceSha1: task.sha1,
    authorFps: swf.fps,
    playFps: PLAY_FPS,
    mode: "baked",
    ...specialFlags(reasons),
    atlases: sheets,
    parts: {},
    subs: {},
    anims,
    dirs: dirsOf(jobs.flatMap((j) => (j.exp ? [j.exp] : []))),
    mats: [],
    cxs: [],
    places: [],
    poses: [],
  };
  if (fallback !== undefined) {
    warnings.push({
      code: "bakedFallback",
      file: task.rel,
      detail: `${fallback}: se hornea (revisión T8)`,
    });
  }
  return finish(
    task,
    meta,
    baked.textures.size,
    frames,
    warnings,
    baked.errors,
    t0,
  );
}

export async function processSpriteFile(
  task: SpriteTask,
): Promise<SpriteFileResult> {
  try {
    if (task.mode === "parts") {
      return (await processParts(task)) as SpriteFileResult;
    }
    if (task.preferParts) {
      const r = await processParts(task, { preferBaked: true });
      if (!("fallback" in r)) return r;
      return await processBaked(task, r.fallback);
    }
    return await processBaked(task);
  } catch (e) {
    return {
      ok: false,
      rel: task.rel,
      error: e instanceof Error ? (e.stack ?? e.message) : String(e),
    };
  }
}

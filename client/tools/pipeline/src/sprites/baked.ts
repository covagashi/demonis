/** T5: modo horneado como reproducción grabada (README §8). */
import fs from "node:fs";
import path from "node:path";

import type { SwfFile } from "../swf/types";
import { ensureDir } from "../util/fs";
import { sha1, sha1File } from "../util/hash";
import { stableStringify } from "../util/json";
import {
  type AnimModel,
  buildAnim,
  buildSub,
  subIds,
  type TimelineModel,
} from "./build";
import { spritesCacheTag } from "./cache";
import { listAnimExports } from "./flatten";
import { type PieceTexture, textureFromSvg } from "./pieces";
import {
  type SimResult,
  type SimTimeline,
  simTimelineOf,
  simulate,
} from "./playback";
import { absPath, renderTicks, type TickJob } from "./tick-render";
import {
  type BakedAnim,
  type BakedFrame,
  type Bounds,
  ROOT_ANIM,
  type SpriteWarning,
} from "./types";

export interface BakeResult {
  anim: BakedAnim;
  /** texturas `f<k>` deduplicadas por hash del PNG */
  textures: PieceTexture[];
  warnings: SpriteWarning[];
}

export interface BakeInput {
  /** nombre del export (o `_root` en las auras) */
  name: string;
  /** reproducción de la animación (ver `simTimelineOf`) */
  sim: SimTimeline;
  /** profundidades de los envoltorios colapsados ("" si no hay) */
  wrapPath: string;
  /** id de carácter del export (0 en las auras) */
  exportId?: number;
}

export interface BakeFileResult {
  anims: Map<string, BakedAnim>;
  /** `f<k>` -> textura */
  textures: Map<string, PieceTexture>;
  warnings: SpriteWarning[];
  errors: string[];
  stats: {
    ticks: number;
    uniqueSvg: number;
    uniqueTextures: number;
    cached: boolean;
  };
}

interface CachedFile {
  anims: Record<string, BakedAnim>;
  textures: Record<
    string,
    {
      hash: string;
      w: number;
      h: number;
      ox: number;
      oy: number;
      empty: boolean;
    }
  >;
  warnings: SpriteWarning[];
  errors: string[];
  stats: { ticks: number; uniqueSvg: number; uniqueTextures: number };
}

function boundsOf(
  frames: BakedFrame[],
  tex: ReadonlyMap<string, PieceTexture>,
): Bounds {
  let x0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (const f of frames) {
    const t = tex.get(f.tex);
    if (!t || t.empty) continue;
    x0 = Math.min(x0, -f.origin[0]);
    x1 = Math.max(x1, -f.origin[0] + t.width / 2);
    y0 = Math.min(y0, -f.origin[1]);
    y1 = Math.max(y1, -f.origin[1] + t.height / 2);
  }
  if (!Number.isFinite(x0)) return [0, 0, 0, 0];
  const r = (v: number): number => Math.round(v * 100) / 100;
  return [r(x0), r(x1), r(y0), r(y1)];
}

/**
 * Hornea todas las animaciones de un fichero con una sola invocación de PHP: simula la
 * reproducción, pide a arakne cada tick con el frame de cada sublínea, rasteriza y deduplica.
 */
export async function bakeFile(
  swfPath: string,
  swfSha1: string,
  file: string,
  inputs: readonly BakeInput[],
  subs: ReadonlyMap<number, SimTimeline>,
  opts: { cacheDir: string },
): Promise<BakeFileResult> {
  const tag = spritesCacheTag();
  const root = path.join(opts.cacheDir, "sprites-baked", tag);
  const texDir = path.join(root, swfSha1);
  const key = sha1(inputs.map((i) => i.name).join("\n"));
  const metaKeyed = path.join(root, `${swfSha1}-${key.slice(0, 8)}.json`);

  if (fs.existsSync(metaKeyed)) {
    const c = JSON.parse(fs.readFileSync(metaKeyed, "utf8")) as CachedFile;
    const textures = new Map<string, PieceTexture>();
    let ok = true;
    for (const [name, t] of Object.entries(c.textures)) {
      const p = path.join(texDir, `${t.hash}.png`);
      if (!fs.existsSync(p)) {
        ok = false;
        break;
      }
      textures.set(name, {
        name,
        png: fs.readFileSync(p),
        width: t.w,
        height: t.h,
        origin: [t.ox, t.oy],
        ...(t.empty ? { empty: true as const } : {}),
      });
    }
    if (ok) {
      return {
        anims: new Map(Object.entries(c.anims)),
        textures,
        warnings: c.warnings,
        errors: c.errors,
        stats: { ...c.stats, cached: true },
      };
    }
  }

  const warnings: SpriteWarning[] = [];
  const errors: string[] = [];
  const sims = inputs.map((i) => simulate(i.sim, subs));
  const jobs: TickJob[] = inputs.map((inp, j) => ({
    name: inp.name === ROOT_ANIM ? null : inp.name,
    ...(inp.exportId ? { id: inp.exportId } : {}),
    ticks: (sims[j] as SimResult).ticks.map((t) => {
      const s: Record<string, number> = {};
      s[inp.wrapPath] = t.f;
      for (const [k, f] of t.subs) s[absPath(inp.wrapPath, k)] = f;
      return { s };
    }),
  }));
  inputs.forEach((inp, j) => {
    if ((sims[j] as SimResult).capped) {
      warnings.push({
        code: "bakeCap",
        file,
        anim: inp.name,
        detail: `la reproducción no repite en ${(sims[j] as SimResult).ticks.length} ticks`,
      });
    }
  });

  const frameTex: string[][] = inputs.map((_, j) =>
    new Array((sims[j] as SimResult).ticks.length).fill(""),
  );
  const svgToTex = new Map<string, string>();
  const texByKey = new Map<string, string>();
  const textures = new Map<string, PieceTexture & { hash: string }>();
  let uniqueSvg = 0;
  let ticks = 0;

  if (jobs.some((j) => j.ticks.length > 0)) {
    for await (const r of renderTicks(swfPath, jobs)) {
      ticks += 1;
      if (r.warning !== undefined) {
        const name = inputs[r.job]?.name;
        const detail = r.warning.replace(/s+/g, " ").slice(0, 120);
        if (!warnings.some((w) => w.anim === name && w.detail === detail)) {
          warnings.push({
            code: "filterIgnored",
            file,
            anim: name as string,
            detail,
          });
        }
      }
      if (r.error === "sin línea de tiempo") {
        // el sprite del export está roto en el SWF (arakne lo da por inexistente): frames vacíos
        const name = inputs[r.job]?.name as string;
        const detail =
          "arakne no construye el sprite del export; frames vacíos";
        if (!warnings.some((w) => w.anim === name && w.detail === detail)) {
          warnings.push({ code: "arakneEmpty", file, anim: name, detail });
        }
      } else if (r.error !== undefined || r.svg === undefined) {
        errors.push(
          `${file} ${inputs[r.job]?.name} tick ${r.tick}: ${r.error}`,
        );
      }
      const svg = r.svg;
      const sh = svg === undefined ? "empty" : sha1(svg);
      let name = svgToTex.get(sh);
      if (name === undefined) {
        uniqueSvg += 1;
        const t = await textureFromSvg(svg);
        const hash = sha1(t.png);
        const tkey = `${hash}|${t.origin[0]}|${t.origin[1]}`;
        name = texByKey.get(tkey);
        if (name === undefined) {
          name = `f${textures.size}`;
          texByKey.set(tkey, name);
          textures.set(name, { name, ...t, hash });
        }
        svgToTex.set(sh, name);
      }
      (frameTex[r.job] as string[])[r.tick] = name;
    }
  }

  const anims = new Map<string, BakedAnim>();
  inputs.forEach((inp, j) => {
    const sim = sims[j] as SimResult;
    const bakedFrames: BakedFrame[] = sim.ticks.map((_, t) => {
      const name = (frameTex[j] as string[])[t] as string;
      const tex = textures.get(name);
      return { tex: name, origin: tex ? tex.origin : [0, 0] };
    });
    const events = sim.ticks.flatMap((t) => t.events);
    anims.set(inp.name, {
      frames: sim.ticks.length,
      loopFrom: sim.loopFrom,
      loops: {},
      next: sim.next,
      boundsPx: boundsOf(bakedFrames, textures),
      events,
      bakedFrames,
    });
  });

  ensureDir(texDir);
  const cached: CachedFile = {
    anims: Object.fromEntries(anims),
    textures: {},
    warnings,
    errors,
    stats: { ticks, uniqueSvg, uniqueTextures: textures.size },
  };
  for (const [name, t] of textures) {
    const p = path.join(texDir, `${t.hash}.png`);
    if (!fs.existsSync(p)) fs.writeFileSync(p, t.png);
    cached.textures[name] = {
      hash: t.hash,
      w: t.width,
      h: t.height,
      ox: t.origin[0],
      oy: t.origin[1],
      empty: t.empty === true,
    };
  }
  fs.writeFileSync(metaKeyed, stableStringify(cached));
  return {
    anims,
    textures,
    warnings,
    errors,
    stats: { ticks, uniqueSvg, uniqueTextures: textures.size, cached: false },
  };
}

/** Subs alcanzables desde un conjunto de animaciones (modelos de `buildSub`). */
export function collectSubs(
  swf: SwfFile,
  file: string,
  anims: readonly AnimModel[],
): Map<number, TimelineModel> {
  const subs = new Map<number, TimelineModel>();
  const pending: number[] = [];
  for (const a of anims) for (const id of subIds(a.flat)) pending.push(id);
  while (pending.length > 0) {
    const id = pending.pop() as number;
    if (subs.has(id)) continue;
    const s = buildSub(swf, file, id);
    subs.set(id, s);
    for (const sid of subIds(s.flat)) pending.push(sid);
  }
  return subs;
}

/** Hornea una animación suelta (pruebas y herramientas). */
export async function bakeAnim(
  swfPath: string,
  swf: SwfFile,
  exportName: string,
  opts: { cacheDir: string; file: string },
): Promise<BakeResult> {
  const exp = listAnimExports(swf).find((e) => e.name === exportName) ?? null;
  const model = buildAnim(swf, opts.file, exportName, exp);
  const subs = collectSubs(swf, opts.file, [model]);
  const sha = await sha1File(swfPath);
  const subSims = new Map<number, SimTimeline>();
  for (const [id, m] of subs) subSims.set(id, simTimelineOf(m));
  const r = await bakeFile(
    swfPath,
    sha,
    opts.file,
    [
      {
        name: exportName,
        sim: simTimelineOf(model),
        wrapPath: model.wrapPath,
        exportId: model.exportId,
      },
    ],
    subSims,
    { cacheDir: opts.cacheDir },
  );
  return {
    anim: r.anims.get(exportName) as BakedAnim,
    textures: [...r.textures.values()],
    warnings: r.warnings,
  };
}

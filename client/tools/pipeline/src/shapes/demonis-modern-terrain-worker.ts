import fs from "node:fs";
import path from "node:path";
import { threadId } from "node:worker_threads";

import { rasterize } from "../raster/resvg";
import { ensureDir } from "../util/fs";
import { exportTimeline } from "../vector/arakne";
import { fixHairlines } from "../vector/hairlines";
import { padToGrid, svgBounds } from "../vector/svg-bounds";
import { SCALE, svgHasContent, trimPng } from "./common";
import { openDmp, readDmpEntry } from "./dmp";

/**
 * Worker de `demonis-modern-terrain` (sprint 29, T13): rasteriza el frame 1 de la línea de tiempo
 * raíz de cada SWF de un banco moderno (`g/<n>.swf`, `o/<n>.swf`, `foreground.swf`) con el mismo
 * camino que las formas estáticas del sprint 07: SVG de arakne, `fixHairlines`, `padToGrid`,
 * resvg a escala 2 y recorte. Cada SWF se identifica por el sha256 que trae el banco; el
 * resultado se guarda en `<cacheRoot>/<sha256>.json` (y `.png`) y se reutiliza entre mapas.
 */

/**
 * SWF de un mismo banco. El worker los saca del banco a `tmpDir`, los rasteriza y los borra: los
 * 9.181 SWF distintos de los 152 mapas pesan unos 4 GB y no se guardan extraídos.
 */
export interface ModernRasterTask {
  /** `<RC>/clips/gfx/modern-packs/<id>.dmp` */
  bank: string;
  mapId: number;
  swfs: { sha256: string; name: string }[];
  cacheRoot: string;
  tmpDir: string;
}

/** Textura de un SWF (mismo significado que `TextureMeta` de `tiles-worker.ts`, frame 1). */
export interface ModernRasterMeta {
  sha256: string;
  /** PNG recortado, relativo a `cacheRoot` (`null` si no dibuja nada) */
  file: string | null;
  w: number;
  h: number;
  canvasW: number;
  canvasH: number;
  ox: number;
  oy: number;
  trimX: number;
  trimY: number;
  empty: boolean;
  /** fallo de arakne o de resvg (la textura queda vacía) */
  error?: string;
  /** defecto conocido de arakne (filtro sin soporte): textura vacía, se guarda en la caché */
  warning?: string;
}

export function metaPath(cacheRoot: string, sha: string): string {
  return path.join(cacheRoot, sha.slice(0, 2), `${sha}.json`);
}

async function rasterOne(
  sha: string,
  svg: string | null,
  cacheRoot: string,
  error: string | undefined,
): Promise<ModernRasterMeta> {
  const empty = (why?: string): ModernRasterMeta => ({
    sha256: sha,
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
    ...(why !== undefined ? { error: why } : {}),
  });
  if (svg === null) {
    const why = error ?? "arakne no produjo SVG";
    // Un filtro que arakne 0.5.3 no sabe pintar es un defecto conocido y estable (como
    // `arakneError` en `shapes-tiles`): textura vacía con aviso, guardada en la caché.
    const filter = /Unsupported filter type: [^\s|]*?(\w+Filter)/.exec(why);
    if (filter)
      return { ...empty(), warning: `arakne: filtro ${filter[1]} sin soporte` };
    return empty(why);
  }
  const b = svgBounds(svg);
  if (!svgHasContent(svg)) {
    return {
      ...empty(),
      canvasW: b.width,
      canvasH: b.height,
      ox: b.originX,
      oy: b.originY,
    };
  }
  const padded = padToGrid(fixHairlines(svg, SCALE), SCALE);
  const r = rasterize(padded.svg, SCALE);
  const t = await trimPng(r.png);
  let file: string | null = null;
  if (!t.empty) {
    file = path.join(sha.slice(0, 2), `${sha}.png`);
    fs.writeFileSync(path.join(cacheRoot, file), t.png);
  }
  return {
    sha256: sha,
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
  };
}

export async function run(task: ModernRasterTask): Promise<ModernRasterMeta[]> {
  const bank = openDmp(fs.readFileSync(task.bank), task.mapId);
  const dir = path.join(
    task.tmpDir,
    `${process.pid}-${threadId}-${task.mapId}`,
  );
  ensureDir(dir);
  const files = new Map<string, string>();
  for (const s of task.swfs) {
    const bytes = readDmpEntry(bank, s.name);
    if (bytes === null) continue;
    const file = path.join(dir, `${s.sha256}.swf`);
    fs.writeFileSync(file, bytes);
    files.set(s.sha256, file);
  }
  const errors = new Map<string, string>();
  let svgs: Map<string, string | null>;
  try {
    svgs = await exportTimeline([...files.values()], undefined, errors);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const out: ModernRasterMeta[] = [];
  for (const s of task.swfs) {
    ensureDir(path.join(task.cacheRoot, s.sha256.slice(0, 2)));
    const file = files.get(s.sha256) ?? "";
    let meta: ModernRasterMeta;
    try {
      meta = await rasterOne(
        s.sha256,
        svgs.get(file) ?? null,
        task.cacheRoot,
        errors.get(file) ??
          (file === "" ? `${s.name} no está en el banco` : undefined),
      );
    } catch (e) {
      meta = {
        sha256: s.sha256,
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
        error:
          (e instanceof Error ? e.message : String(e)).split("\n")[0] ??
          "error",
      };
    }
    // Un fallo no se guarda: la siguiente ejecución lo reintenta (PHP ausente, memoria...).
    if (meta.error === undefined) {
      fs.writeFileSync(
        metaPath(task.cacheRoot, s.sha256),
        `${JSON.stringify(meta)}\n`,
      );
    }
    out.push(meta);
  }
  return out;
}

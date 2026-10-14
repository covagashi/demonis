import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

import type { AtlasInput } from "../atlas/pack";
import { WEBP_TILES } from "../atlas/webp";
import type { Census, CensusFile } from "../census/types";
import type { PipelinePaths } from "../config";
import { writeSources } from "../data/common";
import { parseSwf } from "../swf/parse";
import { ensureDir, globToRegExp } from "../util/fs";
import { sha1, sha1File } from "../util/hash";
import { stableStringify } from "../util/json";
import { runPool } from "../util/pool";
import { writeAtlas } from "./atlas-build";
import {
  type BackgroundEntry,
  writeBackgroundIndexPart,
} from "./backgrounds-index";
import { SCALE, shapesCacheTag } from "./common";
import { buttonsToSprites, symbolsWithButtons } from "./swf-patch";
import type {
  SymbolMeta,
  SymbolResult,
  TextureMeta,
  TileMode,
  TileTask,
} from "./tiles-worker";
import {
  dirBytes,
  mb,
  pruneOldTags,
  recordWarnings,
  reportStage,
  type ShapeWarning,
} from "./warnings";

const WORKER = fileURLToPath(new URL("./tiles-worker.ts", import.meta.url));

/**
 * Páginas de tiles de 2.048 y una sola abierta (revisión final del sprint 12, pregunta 23): el
 * renderer sube a la GPU páginas enteras, y con 4.096 y todas abiertas el mapa 10000 cargaba 13
 * páginas (822 MB) para 8 MB de texturas, porque los frames de cada símbolo se repartían por los
 * huecos de todas las páginas. Con esto, 5 páginas (66 MB); medido en el informe del sprint 12.
 */
const TILE_PACK = { pageMax: 2048, openPages: 1 } as const;

/**
 * Copia del SWF con los botones convertidos en sprites, si alguno de sus símbolos exportados llega
 * a un botón; `null` si no hace falta.
 */
function patchButtons(
  paths: PipelinePaths,
  rel: string,
  abs: string,
): { abs: string; sha1: string; symbols: Set<string> } | null {
  const raw = fs.readFileSync(abs);
  const symbols = symbolsWithButtons(parseSwf(raw, { wantActions: false }));
  if (symbols.size === 0) return null;
  const fix = buttonsToSprites(raw);
  if (!fix) return null;
  const copy = path.join(
    paths.cache,
    "shapes-tiles",
    "buttons",
    ...rel.split("/"),
  );
  ensureDir(path.dirname(copy));
  if (!fs.existsSync(copy) || !fs.readFileSync(copy).equals(fix.swf)) {
    fs.writeFileSync(copy, fix.swf);
  }
  return { abs: copy, sha1: sha1(fix.swf), symbols };
}

/** Símbolos por tarea de worker (cada tarea lanza una invocación de arakne). */
const TASK_SIZE = 100;
/** Fotogramas por segundo de las animaciones de suelos y objetos (TRIPLEFRAMERATE). */
const FPS = 60;

export interface TilesOpts {
  jobs: number;
  /** glob sobre la ruta del SWF relativa a RC (`clips/gfx/o1.swf`) */
  only?: string | undefined;
  /** solo los N primeros símbolos de cada SWF (pruebas) */
  limit?: number | undefined;
}

export interface TileEntry {
  kind: string;
  frames?: number;
  variants?: number;
  child?: true;
  fps?: number;
  isBackground?: true;
  origin: [number, number];
  sizePx: [number, number];
  tex?: string[];
  file?: string;
}

export interface TilesStageResult {
  code: number;
  ground: number;
  object: number;
  /** fondos sueltos producidos por esta etapa (suelos grandes y bibliotecas de Frigost) */
  backgrounds: number;
  textures: number;
  pages: { ground: number; object: number };
  errors: string[];
  warnings: ShapeWarning[];
  unknownWarnings: ShapeWarning[];
}

const byName = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function modeOf(cls: string): TileMode {
  if (cls === "random_child" || cls === "anim_child") return "full";
  if (cls === "procedural") return "first";
  return "own";
}

/** Caja de una textura recortada: tamaño y posición del (0,0) dentro de ella, en px de Flash. */
export function texBox(t: TextureMeta): {
  w: number;
  h: number;
  ox: number;
  oy: number;
} {
  if (t.empty) return { w: t.canvasW, h: t.canvasH, ox: t.ox, oy: t.oy };
  return {
    w: t.w / SCALE,
    h: t.h / SCALE,
    // medios píxeles de Flash: se redondea el ruido de coma flotante (26.900000000000006)
    ox: Math.round(((t.ox * SCALE - t.trimX) / SCALE) * 100) / 100,
    oy: Math.round(((t.oy * SCALE - t.trimY) / SCALE) * 100) / 100,
  };
}

/** Entrada de `tiles.json` de un símbolo a partir de lo que exportó el worker. */
export function tileEntry(
  prefix: "g" | "o",
  meta: SymbolMeta,
): TileEntry | null {
  const n = meta.textures.length;
  const bg = meta.background;
  if (bg) {
    return {
      kind: "static",
      isBackground: true,
      origin: bg.originPx,
      sizePx: bg.sizePx,
      file: `backgrounds/${meta.id}.webp`,
    };
  }
  const t1 = meta.textures[0];
  if (!t1) return null;
  const b1 = texBox(t1);
  const base = {
    origin: [b1.ox, b1.oy] as [number, number],
    sizePx: [b1.w, b1.h] as [number, number],
    tex: meta.textures.map((t) => `${prefix}${meta.id}_f${t.k}`),
  };
  switch (meta.cls) {
    case "static":
      return { kind: "static", ...base };
    case "random_variant":
      return { kind: "random_variant", variants: n, ...base };
    case "random_child":
      return { kind: "random_variant", variants: n, child: true, ...base };
    case "stop_multi":
      return { kind: "stop_multi", frames: n, ...base };
    case "anim_loop":
      return { kind: "anim_loop", frames: n, fps: FPS, ...base };
    case "anim_child":
      return { kind: "anim_loop", frames: n, fps: FPS, child: true, ...base };
    case "procedural":
      return { kind: "procedural", frames: 1, ...base };
    default:
      throw new Error(`clase de símbolo desconocida: ${meta.cls}`);
  }
}

/**
 * Reglas de sanidad por textura (A §9.4, versión del sprint 07). Devuelve los fallos de un
 * símbolo; `bg` indica que es un fondo suelto (sin límite de tamaño).
 */
export function sanityWarnings(
  prefix: "g" | "o",
  meta: SymbolMeta,
): ShapeWarning[] {
  const out: ShapeWarning[] = [];
  const symbol = `${prefix}${meta.id}`;
  const add = (texture: string, rule: string, detail: string): void => {
    out.push({ stage: "shapes-tiles", texture, symbol, rule, detail });
  };
  for (const w of meta.warnings) add(symbol, w.rule, w.detail);
  const bg = meta.background;
  if (bg) {
    const [w, h] = bg.sizePx;
    if (!(w > 0 && h > 0)) add(symbol, "size", `fondo de ${w}x${h} px`);
    const [ox, oy] = bg.originPx;
    if (ox < -0.5 * w || ox > 1.5 * w || oy < -0.5 * h || oy > 1.5 * h) {
      add(
        symbol,
        "origin",
        `origen (${ox}, ${oy}) fuera de ${w}x${h} ampliado un 50 %`,
      );
    }
    return out;
  }
  for (const t of meta.textures) {
    const name = `${symbol}_f${t.k}`;
    if (t.empty) {
      if (t.emptyBy === "arakne") {
        add(
          name,
          "arakneEmpty",
          "arakne no pintó nada pero el SWF sí tiene formas",
        );
      } else {
        out.push({
          stage: "shapes-tiles",
          texture: name,
          symbol,
          rule: "empty",
          detail: "el SWF tampoco dibuja nada en este frame",
          explained:
            "frame vacío confirmado en la lista de visualización del SWF",
        });
      }
      continue;
    }
    const w2 = t.canvasW * SCALE;
    const h2 = t.canvasH * SCALE;
    if (!(t.canvasW > 0 && t.canvasH > 0) || w2 >= 2048 || h2 >= 2048) {
      add(
        name,
        "size",
        `lienzo de ${w2}x${h2} px a escala 2 (debe ser > 0 y < 2048)`,
      );
    }
    const { canvasW: w, canvasH: h, ox, oy } = t;
    if (ox < -0.5 * w || ox > 1.5 * w || oy < -0.5 * h || oy > 1.5 * h) {
      add(
        name,
        "origin",
        `origen (${ox}, ${oy}) fuera del lienzo ${w}x${h} ampliado un 50 %`,
      );
    }
    if (
      prefix === "g" &&
      meta.textures.length === 1 &&
      Math.abs(w - 53) <= 3 &&
      Math.abs(h - 27) <= 3 &&
      (Math.abs(ox - w / 2) > 1 || Math.abs(oy - h / 2) > 1)
    ) {
      add(
        name,
        "groundCenter",
        `suelo de ${w}x${h} con el origen en (${ox}, ${oy}), centro (${w / 2}, ${h / 2})`,
      );
    }
  }
  return out;
}

function loadCensus(paths: PipelinePaths): Census {
  const p = path.join(paths.build, "census.json");
  if (!fs.existsSync(p)) {
    throw new Error(`falta ${p}: ejecuta antes \`pnpm pipeline census\``);
  }
  return JSON.parse(fs.readFileSync(p, "utf8")) as Census;
}

interface FileJob {
  file: CensusFile;
  family: "ground" | "object";
  frigost: boolean;
  symbols: { id: string; cls: string; frames: number }[];
}

/** Familias de la etapa a partir del censo, resolviendo los duplicados de objeto. */
export function planTiles(
  census: Census,
  opts: { only?: string | undefined; limit?: number | undefined },
): FileJob[] {
  const re = opts.only ? globToRegExp(opts.only) : null;
  const chosen = new Map<string, string>();
  for (const d of census.duplicates) chosen.set(d.id, d.chosen);
  const jobs: FileJob[] = [];
  for (const f of census.files) {
    if (!f.symbols) continue;
    let family: "ground" | "object";
    let frigost = false;
    if (f.category === "ground") family = "ground";
    else if (f.category === "background" && f.sub === "frigostLib") {
      family = "ground";
      frigost = true;
    } else if (f.category === "object") family = "object";
    else continue;
    if (re && !re.test(f.path)) continue;
    const base = f.path.slice(f.path.lastIndexOf("/") + 1);
    let symbols = Object.entries(f.symbols)
      .filter(
        ([id]) => family !== "object" || (chosen.get(id) ?? base) === base,
      )
      .map(([id, s]) => ({ id, cls: s.cls, frames: s.frames }))
      .sort((a, b) => Number(a.id) - Number(b.id));
    if (opts.limit !== undefined) symbols = symbols.slice(0, opts.limit);
    jobs.push({ file: f, family, frigost, symbols });
  }
  return jobs.sort((a, b) => byName(a.file.path, b.file.path));
}

export async function stageShapesTiles(
  paths: PipelinePaths,
  opts: TilesOpts,
): Promise<TilesStageResult> {
  const census = loadCensus(paths);
  const plan = planTiles(census, opts);
  const tag = shapesCacheTag(["shapes/tiles-worker.ts"]);
  const cacheDir = path.join(paths.cache, "shapes-tiles");
  const cacheRoot = path.join(cacheDir, tag);
  const arakneCache = path.join(paths.cache, "arakne");
  ensureDir(cacheRoot);

  // 1) tareas: por SWF y modo de exportación, en tandas de TASK_SIZE símbolos
  const tasks: TileTask[] = [];
  const sources: Record<string, string> = {};
  for (const job of plan) {
    const swfAbs = path.join(paths.rc, ...job.file.path.split("/"));
    const swfSha1 = job.file.sha1 || (await sha1File(swfAbs));
    sources[job.file.path] = swfSha1;
    // símbolos con botones (arakne no los dibuja): se exportan desde una copia del SWF con los
    // botones convertidos en sprites (`swf-patch.ts`, sprint 10 T5); el resto, desde el original
    const patched = patchButtons(paths, job.file.path, swfAbs);
    for (const mode of ["own", "full", "first"] as const) {
      const all = job.symbols.filter((s) => modeOf(s.cls) === mode);
      const groups = [
        {
          syms: all.filter((s) => !patched?.symbols.has(s.id)),
          abs: swfAbs,
          sha: swfSha1,
        },
        {
          syms: all.filter((s) => patched?.symbols.has(s.id)),
          abs: patched?.abs ?? swfAbs,
          sha: patched?.sha1 ?? swfSha1,
        },
      ];
      for (const g of groups) {
        for (let i = 0; i < g.syms.length; i += TASK_SIZE) {
          tasks.push({
            swfAbs: g.abs,
            swfRel: job.file.path,
            swfSha1: g.sha,
            family: job.family,
            frigost: job.frigost,
            mode,
            symbols: g.syms.slice(i, i + TASK_SIZE),
            cacheRoot,
            arakneCache,
          });
        }
      }
    }
  }
  const t0 = Date.now();
  const perTask = await runPool<TileTask, SymbolResult[]>(
    tasks,
    WORKER,
    opts.jobs,
  );
  const results = perTask.flat();
  // directorio de caché de cada símbolo (el del SWF del que se exportó)
  const shaOfSymbol = new Map<string, string>();
  perTask.forEach((rs, i) => {
    for (const r of rs) {
      if (r.ok)
        shaOfSymbol.set(
          `${r.swfRel}#${r.meta.id}`,
          tasks[i]?.swfSha1 as string,
        );
    }
  });
  const errors = results
    .filter((r): r is Extract<SymbolResult, { ok: false }> => !r.ok)
    .map((r) => `${r.swfRel} ${r.id}: ${r.error.split("\n")[0]}`);
  const cached = results.filter((r) => r.ok && r.cached).length;

  // 2) índice por familia
  const metas = {
    ground: new Map<string, { meta: SymbolMeta; swfSha1: string }>(),
    object: new Map<string, { meta: SymbolMeta; swfSha1: string }>(),
  };
  const sha1Of = new Map(
    plan.map((j) => [j.file.path, sources[j.file.path] as string]),
  );
  const familyOf = new Map(plan.map((j) => [j.file.path, j.family]));
  for (const r of results) {
    if (!r.ok) continue;
    const fam = familyOf.get(r.swfRel) as "ground" | "object";
    metas[fam].set(r.meta.id, {
      meta: r.meta,
      swfSha1:
        shaOfSymbol.get(`${r.swfRel}#${r.meta.id}`) ??
        (sha1Of.get(r.swfRel) as string),
    });
  }

  const warnings: ShapeWarning[] = [];
  const tilesOut: {
    ground: Record<string, TileEntry>;
    object: Record<string, TileEntry>;
  } = {
    ground: {},
    object: {},
  };
  const bgEntries: Record<string, BackgroundEntry> = {};
  const atlasInputs: { ground: AtlasInput[]; object: AtlasInput[] } = {
    ground: [],
    object: [],
  };
  let backgrounds = 0;
  let textures = 0;
  const outBg = path.join(paths.out, "backgrounds");
  ensureDir(outBg);
  const wantedBg = new Set<string>();

  for (const fam of ["ground", "object"] as const) {
    const prefix = fam === "ground" ? "g" : "o";
    const ids = [...metas[fam].keys()].sort((a, b) => Number(a) - Number(b));
    for (const id of ids) {
      const { meta, swfSha1 } = metas[fam].get(id) as {
        meta: SymbolMeta;
        swfSha1: string;
      };
      warnings.push(...sanityWarnings(prefix, meta));
      const entry = tileEntry(prefix, meta);
      if (!entry) {
        errors.push(`${prefix}${id}: sin texturas`);
        continue;
      }
      tilesOut[fam][id] = entry;
      const symDir = path.join(cacheRoot, swfSha1);
      if (meta.background) {
        backgrounds++;
        const file = `${id}.webp`;
        fs.copyFileSync(
          path.join(symDir, meta.background.file),
          path.join(outBg, file),
        );
        wantedBg.add(file);
        const be: BackgroundEntry = {
          file: `backgrounds/${file}`,
          originPx: meta.background.originPx,
          sizePx: meta.background.sizePx,
        };
        if (meta.background.bitmapPx) be.bitmapPx = meta.background.bitmapPx;
        bgEntries[id] = be;
        continue;
      }
      for (const t of meta.textures) {
        textures++;
        atlasInputs[fam].push(textureInput(prefix, id, t, symDir));
      }
    }
  }

  // fondos sueltos de ejecuciones anteriores que ya no existen (solo con la lista completa)
  if (opts.only === undefined && opts.limit === undefined) {
    for (const f of fs.readdirSync(outBg)) {
      if (/^\d+\.webp$/.test(f) && !wantedBg.has(f))
        fs.rmSync(path.join(outBg, f), { force: true });
    }
  }

  // 3) atlas
  const pages = { ground: 0, object: 0 };
  const sheets: string[] = [];
  for (const fam of ["ground", "object"] as const) {
    if (atlasInputs[fam].length === 0) continue;
    const r = await writeAtlas({
      outDir: path.join(paths.out, "tiles", "atlas"),
      baseName: fam,
      inputs: atlasInputs[fam],
      webp: WEBP_TILES,
      cacheDir: path.join(cacheDir, "atlas"),
      concurrency: opts.jobs,
      pack: TILE_PACK,
      tag: shapesCacheTag([
        "shapes/tiles-worker.ts",
        "shapes/atlas-build.ts",
        "atlas/pack.ts",
        "atlas/pixi-sheet.ts",
        "atlas/webp.ts",
      ]),
    });
    pages[fam] = r.pages;
    for (const s of r.sheets) sheets.push(`tiles/atlas/${s}`);
  }

  // 4) tiles.json y fondos
  const duplicates = census.duplicates
    .filter((d) => metas.object.has(d.id))
    .map((d) => ({
      id: d.id,
      files: d.files,
      chosen: d.chosen,
      sameContent: d.sameContent,
    }));
  ensureDir(path.join(paths.out, "tiles"));
  fs.writeFileSync(
    path.join(paths.out, "tiles", "tiles.json"),
    stableStringify({
      ground: tilesOut.ground,
      object: tilesOut.object,
      duplicates,
      atlases: sheets,
    }),
  );
  writeBackgroundIndexPart(paths, "tiles", bgEntries);

  writeSources(path.join(paths.cache, "shapes-tiles"), sources);
  pruneOldTags(cacheDir, [tag, "atlas"]);
  const unknownWarnings = recordWarnings(paths, "shapes-tiles", warnings);
  const g = Object.keys(tilesOut.ground).length;
  const o = Object.keys(tilesOut.object).length;
  reportStage(
    paths,
    "shapes-tiles",
    `shapes-tiles: g=${g} o=${o}, fondos=${backgrounds}, texturas=${textures}, páginas g=${pages.ground} o=${pages.object}, ${cached} símbolos de caché, ${((Date.now() - t0) / 1000).toFixed(0)} s, ${errors.length} errores, ${warnings.length} avisos (${unknownWarnings.length} sin explicar)`,
    [
      `atlas ground: ${pages.ground} páginas, object: ${pages.object} páginas`,
      `salida: ${mb(dirBytes(path.join(paths.out, "tiles")))} en tiles/, ${mb(dirBytes(path.join(paths.out, "backgrounds")))} en backgrounds/`,
    ],
  );
  for (const e of errors.slice(0, 10)) console.error(`  ${e}`);
  for (const w of unknownWarnings.slice(0, 10)) {
    console.error(`  aviso ${w.rule}: ${w.texture} ${w.detail}`);
  }
  return {
    code: errors.length > 0 || unknownWarnings.length > 0 ? 1 : 0,
    ground: g,
    object: o,
    backgrounds,
    textures,
    pages,
    errors,
    warnings,
    unknownWarnings,
  };
}

function textureInput(
  prefix: "g" | "o",
  id: string,
  t: TextureMeta,
  symDir: string,
): AtlasInput {
  const name = `${prefix}${id}_f${t.k}`;
  const sourceW = Math.round(t.canvasW * SCALE);
  const sourceH = Math.round(t.canvasH * SCALE);
  const file = t.file ? path.join(symDir, t.file) : null;
  const fp = file
    ? `${fs.statSync(file).size}:${fs.statSync(file).mtimeMs}`
    : "empty";
  return {
    name,
    width: t.w,
    height: t.h,
    anchor: { x: t.ox / t.canvasW, y: t.oy / t.canvasH },
    sourceSize: { w: sourceW, h: sourceH },
    offset: { x: t.trimX, y: t.trimY },
    load: async () =>
      file
        ? fs.readFileSync(file)
        : sharp({
            create: {
              width: 1,
              height: 1,
              channels: 4,
              background: { r: 0, g: 0, b: 0, alpha: 0 },
            },
          })
            .png()
            .toBuffer(),
    fp,
  };
}

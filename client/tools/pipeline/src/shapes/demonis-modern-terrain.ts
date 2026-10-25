import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

import type { AtlasInput } from "../atlas/pack";
import { WEBP_TILES } from "../atlas/webp";
import type { PipelinePaths } from "../config";
import { writeSources } from "../data/common";
import { ensureDir, globToRegExp } from "../util/fs";
import { sha1File } from "../util/hash";
import { stableStringify } from "../util/json";
import { runPool } from "../util/pool";
import { writeAtlas } from "./atlas-build";
import { SCALE, shapesCacheTag } from "./common";
import {
  type ModernRasterMeta,
  type ModernRasterTask,
  metaPath,
} from "./demonis-modern-terrain-worker";
import { type DmpBank, loadDmp, readDmpIndex } from "./dmp";
import { type ModernLoaderMap, readModernLoader } from "./modern-loader";
import { texBox } from "./tiles";
import { pruneOldTags } from "./warnings";

/**
 * Etapa `demonis-modern-terrain` (sprint 29, T13): decorado propio de los mapas modernos de
 * Demonis. El Flash (`loader.swf`, `DemonisModernTerrain`, ver `modern-loader.ts`) dibuja los
 * mapas que admite con los suelos `g/<n>.swf`, los objetos `o/<n>.swf` y el primer plano
 * `foreground.swf` de su banco `clips/gfx/modern-packs/<id>.dmp` (ver `dmp.ts`), en lugar de los
 * símbolos de la biblioteca global. Esta etapa extrae esos SWF, los rasteriza como las formas
 * estáticas del sprint 07 y escribe, por mapa, una biblioteca con el mismo formato que
 * `tiles/` (la lee `createTileLibrary` con otra URL base):
 *
 * - `demonis/modern-terrain/<id>/tiles/tiles.json` y `tiles/atlas/{ground,object}-<n>.{json,webp}`;
 *   el objeto `0` es el primer plano (el id 0 nunca es una pieza de celda).
 * - `demonis/modern-terrain/<id>/backgrounds/index.json` (vacío: el Flash pone `backgroundNum = 0`).
 * - `demonis/modern-terrain/<id>/map.json`: `graphics` (la condición `admit` del loader), `floors`
 *   y `suns`.
 * - `demonis/modern-terrain/index.json`: los mapas publicados.
 *
 * `--only` acepta una lista de ids (`20605,20620`) o un glob sobre el id (`206*`); `--limit N`, los
 * N primeros mapas. El índice se rehace con lo que haya publicado en `assets-out`.
 */

const WORKER = fileURLToPath(
  new URL("./demonis-modern-terrain-worker.ts", import.meta.url),
);

/** Páginas de 2.048 llenadas de una en una, como las de `shapes-tiles` (`TILE_PACK`). */
const TILE_PACK = { pageMax: 2048, openPages: 1 } as const;
/** SWF por tarea de worker (una invocación de arakne). */
const TASK_SIZE = 60;
/** Mapas cuyas páginas se codifican a la vez. */
const MAP_LANES = 6;
/** Objeto reservado para el primer plano en la biblioteca de cada mapa. */
const FOREGROUND_OBJECT = 0;

const MODERN_TERRAIN_DIR = "demonis/modern-terrain";
const PACKS = "clips/gfx/modern-packs";

export interface ModernTerrainOpts {
  jobs: number;
  only?: string | undefined;
  limit?: number | undefined;
}

export interface ModernTerrainResult {
  code: number;
  maps: number;
  textures: number;
  rasterized: number;
  cached: number;
  errors: string[];
  /** bancos que no usa el Flash (sin entrada en `DemonisModernTerrain.maps`) */
  unusedBanks: number;
  bytes: number;
}

/** Ficheros de un mapa que usa el Flash: los suelos y objetos de `graphics` y el primer plano. */
export function mapResources(map: ModernLoaderMap): {
  ground: number[];
  object: number[];
} {
  const ground = new Set<number>();
  const object = new Set<number>();
  for (const [g, o] of map.graphics) {
    if (g !== 0) ground.add(g);
    if (o !== 0) object.add(o);
  }
  const byNum = (a: number, b: number): number => a - b;
  return {
    ground: [...ground].sort(byNum),
    object: [...object].sort(byNum),
  };
}

/** Selección de mapas por `--only` (lista de ids o glob sobre el id) y `--limit`. */
export function selectMaps(
  ids: number[],
  opts: { only?: string | undefined; limit?: number | undefined },
): number[] {
  let out = [...ids].sort((a, b) => a - b);
  const only = opts.only?.trim();
  if (only) {
    if (/^[\d,\s]+$/.test(only)) {
      const want = new Set(
        only
          .split(",")
          .map((s) => Number(s.trim()))
          .filter((n) => Number.isInteger(n)),
      );
      out = out.filter((id) => want.has(id));
    } else {
      const re = globToRegExp(only);
      out = out.filter((id) => re.test(String(id)));
    }
  }
  if (opts.limit !== undefined) out = out.slice(0, opts.limit);
  return out;
}

interface TileJsonEntry {
  kind: "static";
  origin: [number, number];
  sizePx: [number, number];
  tex: string[];
}

/** Entrada de `tiles.json` de una textura rasterizada (siempre `static`, un frame). */
export function modernTileEntry(
  prefix: "g" | "o",
  num: number,
  meta: ModernRasterMeta,
): TileJsonEntry {
  const b = texBox({ ...meta, k: 1 });
  return {
    kind: "static",
    origin: [b.ox, b.oy],
    sizePx: [b.w, b.h],
    tex: [`${prefix}${num}_f1`],
  };
}

function textureInput(
  name: string,
  meta: ModernRasterMeta,
  cacheRoot: string,
): AtlasInput {
  const file = meta.file ? path.join(cacheRoot, meta.file) : null;
  return {
    name,
    width: meta.w,
    height: meta.h,
    anchor: { x: meta.ox / meta.canvasW, y: meta.oy / meta.canvasH },
    sourceSize: {
      w: Math.round(meta.canvasW * SCALE),
      h: Math.round(meta.canvasH * SCALE),
    },
    offset: { x: meta.trimX, y: meta.trimY },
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
    fp: file ? `${meta.sha256}:${meta.w}x${meta.h}` : "empty",
  };
}

/** Textura de más de `BIG_PX` px a escala 2: va a una página aparte con `meta.scale = "1"`. */
const BIG_PX = 4094;

/** ¿La textura recortada no cabe en una página de 4.096 a escala 2? */
export function isBigTexture(meta: ModernRasterMeta): boolean {
  return meta.w > BIG_PX || meta.h > BIG_PX;
}

/**
 * La misma textura a escala 1 (mitad de resolución): Pixi lee la escala de cada página
 * (`meta.scale`), así que el sprite mide lo mismo en px de Flash. Solo para las que no caben a
 * escala 2 (el suelo 1 de algunos mapas, el fondo completo del mapa, llega a 4.772 px).
 */
function textureInputHalf(
  name: string,
  meta: ModernRasterMeta,
  cacheRoot: string,
): AtlasInput {
  const full = textureInput(name, meta, cacheRoot);
  const w = Math.max(1, Math.round(meta.w / 2));
  const h = Math.max(1, Math.round(meta.h / 2));
  return {
    ...full,
    width: w,
    height: h,
    sourceSize: {
      w: Math.round(meta.canvasW),
      h: Math.round(meta.canvasH),
    },
    offset: { x: Math.round(meta.trimX / 2), y: Math.round(meta.trimY / 2) },
    load: async () =>
      sharp(await (full.load as () => Promise<Buffer>)())
        .resize(w, h, { fit: "fill", kernel: "lanczos3" })
        .png()
        .toBuffer(),
    fp: `${full.fp}:x1`,
  };
}

function dirBytes(dir: string): number {
  if (!fs.existsSync(dir)) return 0;
  let n = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    n += e.isDirectory() ? dirBytes(p) : fs.statSync(p).size;
  }
  return n;
}

export async function stageDemonisModernTerrain(
  paths: PipelinePaths,
  opts: ModernTerrainOpts,
): Promise<ModernTerrainResult> {
  const t0 = Date.now();
  const errors: string[] = [];
  const loaderPath = path.join(paths.rc, "loader.swf");
  const catalog = readModernLoader(fs.readFileSync(loaderPath));
  const packsDir = path.join(paths.rc, ...PACKS.split("/"));
  const index = readDmpIndex(packsDir);
  const unusedBanks = Object.keys(index.maps).filter(
    (id) => !catalog.maps.has(Number(id)),
  ).length;
  const chosen = selectMaps([...catalog.maps.keys()], opts);

  const tag = shapesCacheTag([
    "shapes/demonis-modern-terrain-worker.ts",
    "shapes/dmp.ts",
  ]);
  const stageCache = path.join(paths.cache, "demonis-modern-terrain");
  const cacheRoot = path.join(stageCache, tag);
  const tmpDir = path.join(stageCache, "tmp");
  ensureDir(cacheRoot);

  // 1) por mapa, qué SWF necesita (por sha256) y cuáles faltan en la caché de raster
  interface MapPlan {
    map: ModernLoaderMap;
    ground: Map<number, string>;
    object: Map<number, string>;
    foreground: string | null;
    missing: { ground: number[]; object: number[] };
  }
  const plans: MapPlan[] = [];
  /** SWF sin raster en la caché: el primer banco (y nombre) donde aparece cada sha256. */
  const pending = new Map<string, { mapId: number; name: string }>();
  for (const mapId of chosen) {
    const map = catalog.maps.get(mapId) as ModernLoaderMap;
    let bank: DmpBank;
    try {
      bank = loadDmp(packsDir, index, mapId);
    } catch (e) {
      errors.push(`${mapId}: ${e instanceof Error ? e.message : String(e)}`);
      continue;
    }
    const res = mapResources(map);
    const plan: MapPlan = {
      map,
      ground: new Map(),
      object: new Map(),
      foreground: null,
      missing: { ground: [], object: [] },
    };
    const want = (name: string): string | null => {
      const e = bank.entries.get(name);
      if (!e) return null;
      if (
        !fs.existsSync(metaPath(cacheRoot, e.sha256)) &&
        !pending.has(e.sha256)
      ) {
        pending.set(e.sha256, { mapId, name });
      }
      return e.sha256;
    };
    for (const n of res.ground) {
      const sha = want(`g/${n}.swf`);
      if (sha === null) plan.missing.ground.push(n);
      else plan.ground.set(n, sha);
    }
    for (const n of res.object) {
      const sha = want(`o/${n}.swf`);
      if (sha === null) plan.missing.object.push(n);
      else plan.object.set(n, sha);
    }
    plan.foreground = want("foreground.swf");
    plans.push(plan);
  }

  // 2) raster de lo que falta: tandas de un mismo banco (el worker lo abre una vez por tanda)
  const byBank = new Map<number, { sha256: string; name: string }[]>();
  for (const [sha256, { mapId, name }] of pending) {
    const list = byBank.get(mapId) ?? [];
    list.push({ sha256, name });
    byBank.set(mapId, list);
  }
  const tasks: ModernRasterTask[] = [];
  for (const [mapId, list] of byBank) {
    for (let i = 0; i < list.length; i += TASK_SIZE) {
      tasks.push({
        bank: path.join(packsDir, `${mapId}.dmp`),
        mapId,
        swfs: list.slice(i, i + TASK_SIZE),
        cacheRoot,
        tmpDir,
      });
    }
  }
  const rasterStart = Date.now();
  const fresh = (
    await runPool<ModernRasterTask, ModernRasterMeta[]>(
      tasks,
      WORKER,
      opts.jobs,
    )
  ).flat();
  const rasterSeconds = (Date.now() - rasterStart) / 1000;
  const metas = new Map<string, ModernRasterMeta>();
  for (const m of fresh) metas.set(m.sha256, m);
  const metaOf = (sha: string): ModernRasterMeta => {
    const hit = metas.get(sha);
    if (hit) return hit;
    const m = JSON.parse(
      fs.readFileSync(metaPath(cacheRoot, sha), "utf8"),
    ) as ModernRasterMeta;
    metas.set(sha, m);
    return m;
  };
  for (const m of fresh) {
    if (m.error !== undefined) errors.push(`${m.sha256}: ${m.error}`);
  }

  // 3) biblioteca por mapa
  const outRoot = path.join(paths.out, ...MODERN_TERRAIN_DIR.split("/"));
  let textures = 0;
  const big: string[] = [];
  const warnings: string[] = [];
  // Varios mapas a la vez (la codificación WebP de cada página es de un solo hilo): `MAP_LANES`
  // mapas con `pageJobs` páginas cada uno. La salida no depende del orden.
  const lanes = Math.max(1, Math.min(MAP_LANES, opts.jobs));
  const pageJobs = Math.max(1, Math.floor(opts.jobs / lanes));
  const buildMap = async (plan: MapPlan): Promise<void> => {
    const id = plan.map.mapId;
    const mapOut = path.join(outRoot, String(id));
    const tiles: {
      ground: Record<string, TileJsonEntry>;
      object: Record<string, TileJsonEntry>;
    } = { ground: {}, object: {} };
    type Fam = "ground" | "object" | "ground-x1" | "object-x1";
    const inputs: Record<Fam, AtlasInput[]> = {
      ground: [],
      object: [],
      "ground-x1": [],
      "object-x1": [],
    };
    const add = (fam: "ground" | "object", num: number, sha: string): void => {
      const meta = metaOf(sha);
      const prefix = fam === "ground" ? "g" : "o";
      const name = `${prefix}${num}_f1`;
      tiles[fam][String(num)] = modernTileEntry(prefix, num, meta);
      if (meta.warning !== undefined)
        warnings.push(`${id} ${name}: ${meta.warning}`);
      if (!isBigTexture(meta)) {
        inputs[fam].push(textureInput(name, meta, cacheRoot));
      } else if (meta.w / 2 <= BIG_PX && meta.h / 2 <= BIG_PX) {
        inputs[`${fam}-x1`].push(textureInputHalf(name, meta, cacheRoot));
        big.push(`${id} ${name} ${meta.w}x${meta.h} a escala 1`);
      } else {
        errors.push(
          `${id}: ${name} de ${meta.w}x${meta.h} px no cabe ni a escala 1`,
        );
      }
      textures++;
    };
    for (const [n, sha] of plan.ground) add("ground", n, sha);
    for (const [n, sha] of plan.object) add("object", n, sha);
    if (plan.foreground !== null)
      add("object", FOREGROUND_OBJECT, plan.foreground);

    const atlases: string[] = [];
    for (const fam of ["ground", "object", "ground-x1", "object-x1"] as const) {
      const atlasDir = path.join(mapOut, "tiles", "atlas");
      if (inputs[fam].length === 0) {
        const stale = new RegExp(`^${fam}-\\d+\\.(json|webp)$`);
        for (const f of fs.existsSync(atlasDir)
          ? fs.readdirSync(atlasDir)
          : []) {
          if (stale.test(f)) fs.rmSync(path.join(atlasDir, f));
        }
        continue;
      }
      const r = await writeAtlas({
        outDir: atlasDir,
        baseName: fam,
        inputs: inputs[fam],
        scale: fam.endsWith("-x1") ? "1" : "2",
        webp: WEBP_TILES,
        cacheDir: path.join(stageCache, "atlas", String(id)),
        concurrency: pageJobs,
        pack: TILE_PACK,
        tag: shapesCacheTag([
          "shapes/demonis-modern-terrain-worker.ts",
          "shapes/atlas-build.ts",
          "atlas/pack.ts",
          "atlas/pixi-sheet.ts",
          "atlas/webp.ts",
        ]),
      });
      for (const s of r.sheets) atlases.push(`tiles/atlas/${s}`);
    }
    ensureDir(path.join(mapOut, "tiles"));
    ensureDir(path.join(mapOut, "backgrounds"));
    fs.writeFileSync(
      path.join(mapOut, "tiles", "tiles.json"),
      stableStringify({ ...tiles, duplicates: [], atlases }),
    );
    fs.writeFileSync(
      path.join(mapOut, "backgrounds", "index.json"),
      stableStringify({}),
    );
    fs.writeFileSync(
      path.join(mapOut, "map.json"),
      stableStringify({
        schema: 1,
        mapId: id,
        graphics: plan.map.graphics,
        floors: plan.map.floors,
        suns: plan.map.suns,
        foreground: plan.foreground === null ? null : FOREGROUND_OBJECT,
        missing: plan.missing,
      }),
    );
    for (const n of plan.missing.ground) errors.push(`${id}: falta g/${n}.swf`);
    for (const n of plan.missing.object) errors.push(`${id}: falta o/${n}.swf`);
  };
  let nextPlan = 0;
  const lane = async (): Promise<void> => {
    while (nextPlan < plans.length) {
      const plan = plans[nextPlan++] as MapPlan;
      await buildMap(plan);
    }
  };
  await Promise.all(Array.from({ length: lanes }, lane));
  big.sort();
  warnings.sort();
  errors.sort();

  // 4) índice global con lo publicado (también lo de ejecuciones anteriores con `--only`)
  ensureDir(outRoot);
  const published: Record<
    string,
    { foreground: boolean; ground: number; object: number }
  > = {};
  for (const d of fs.readdirSync(outRoot).sort()) {
    const mp = path.join(outRoot, d, "map.json");
    const tp = path.join(outRoot, d, "tiles", "tiles.json");
    if (!/^\d+$/.test(d) || !catalog.maps.has(Number(d))) continue;
    if (!fs.existsSync(mp) || !fs.existsSync(tp)) continue;
    const m = JSON.parse(fs.readFileSync(mp, "utf8")) as {
      foreground: number | null;
    };
    const t = JSON.parse(fs.readFileSync(tp, "utf8")) as {
      ground: Record<string, unknown>;
      object: Record<string, unknown>;
    };
    published[d] = {
      foreground: m.foreground !== null,
      ground: Object.keys(t.ground).length,
      object: Object.keys(t.object).length - (m.foreground !== null ? 1 : 0),
    };
  }
  fs.writeFileSync(
    path.join(outRoot, "index.json"),
    stableStringify({ schema: 1, maps: published }),
  );

  // 5) orígenes para el manifiesto (bancos con el sha256 de INDEX.json, como los valida Demonis)
  const sourcesPath = path.join(stageCache, "sources.json");
  const sources: Record<string, string> = fs.existsSync(sourcesPath)
    ? (JSON.parse(fs.readFileSync(sourcesPath, "utf8")) as Record<
        string,
        string
      >)
    : {};
  for (const k of Object.keys(sources)) {
    const m = /\/(\d+)\.dmp$/.exec(k);
    if (m && published[m[1] as string] === undefined) delete sources[k];
  }
  sources["loader.swf"] = await sha1File(loaderPath);
  for (const plan of plans) {
    const id = String(plan.map.mapId);
    sources[`${PACKS}/${id}.dmp`] = (
      index.maps[id] as { sha256: string }
    ).sha256;
  }
  writeSources(stageCache, sources);
  pruneOldTags(stageCache, [tag, "atlas"]);

  const bytes = dirBytes(outRoot);
  const cached = textures - fresh.length;
  const line = `demonis-modern-terrain: ${plans.length} mapas (${Object.keys(published).length} publicados, ${catalog.maps.size} en el loader, ${unusedBanks} bancos sin uso), ${textures} texturas, ${fresh.length} SWF rasterizados en ${rasterSeconds.toFixed(0)} s, ${((Date.now() - t0) / 1000).toFixed(0)} s, ${(bytes / (1024 * 1024)).toFixed(1)} MB, ${warnings.length} avisos, ${errors.length} errores`;
  console.log(line);
  for (const b of big) console.log(`  textura grande: ${b}`);
  for (const w of warnings) console.log(`  aviso: ${w}`);
  for (const e of errors.slice(0, 10)) console.error(`  ${e}`);
  ensureDir(paths.build);
  fs.writeFileSync(
    path.join(paths.build, "demonis-modern-terrain-summary.txt"),
    `${[line, ...big.map((b) => `  grande: ${b}`), ...warnings.map((w) => `  aviso: ${w}`), ...errors.map((e) => `  error: ${e}`)].join("\n")}\n`,
  );
  return {
    code: errors.length > 0 ? 1 : 0,
    maps: plans.length,
    textures,
    rasterized: fresh.length,
    cached: Math.max(0, cached),
    errors,
    unusedBanks,
    bytes,
  };
}

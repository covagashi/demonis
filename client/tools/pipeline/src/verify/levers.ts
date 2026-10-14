/**
 * Palancas de tamaño medidas (sprint 10, T3). No cambia la salida: mide, sobre una muestra de
 * páginas y ficheros de cada categoría, cuánto bajaría el tamaño con cada palanca y extrapola al
 * total de la categoría. Lo usa la revisión T5 para decidir el presupuesto con cifras.
 *
 * Palancas (todas medidas con la herramienta del pipeline, sharp/libvips y zlib de Node):
 *  - `q85`, `q80`: recodificar las páginas WebP con esa calidad (alfa a 100, como hoy);
 *  - `q80a90`: calidad 80 y `alphaQuality` 90;
 *  - `scale1`: reducir las páginas a la mitad (equivale a rasterizar a escala 1; la reducción de la
 *    página aproxima el resultado nativo) con la calidad actual;
 *  - `brotli`: brotli 11 frente al gzip 9 actual en JSON (meta, mapas, idiomas);
 *  - `dedupe`: texturas idénticas (mismos píxeles) y ficheros idénticos.
 */
import fs from "node:fs";
import path from "node:path";
import { brotliCompressSync, constants, gunzipSync, gzipSync } from "node:zlib";
import sharp from "sharp";

import { WEBP_SPRITES, WEBP_TILES } from "../atlas/webp";
import type { PipelinePaths } from "../config";
import { toRel, walk } from "../util/fs";
import { sha1 } from "../util/hash";
import { type BudgetFile, folderBytes } from "./budget";

const MIB = 1024 * 1024;

export interface WebpLever {
  /** páginas medidas y bytes de esas páginas hoy */
  sample: { pages: number; bytes: number };
  /** razón nuevo/actual medida en la muestra */
  ratio: Record<"q85" | "q80" | "q80a90" | "scale1", number>;
}

export interface LeverRow {
  category: string;
  /** MiB hoy (todo el contenido de la categoría) */
  mib: number;
  /** MiB de páginas WebP (lo que las palancas de imagen pueden tocar) */
  webpMib: number;
  /** MiB de JSON o ficheros de texto comprimibles (lo que toca brotli) */
  jsonMib: number;
  /** ahorro estimado en MiB por palanca (positivo = baja el tamaño) */
  saving: Partial<
    Record<"q85" | "q80" | "q80a90" | "scale1" | "brotli" | "dedupe", number>
  >;
  notes: string[];
}

function webpPages(paths: PipelinePaths, dirs: string[]): string[] {
  const out: string[] = [];
  for (const d of dirs) {
    const abs = path.join(paths.out, d);
    if (!fs.existsSync(abs)) continue;
    for (const f of walk(abs)) if (f.endsWith(".webp")) out.push(f);
  }
  return out;
}

const evenly = <T>(xs: T[], n: number): T[] =>
  xs.length <= n
    ? xs
    : Array.from(
        { length: n },
        (_, i) => xs[Math.floor(((i + 0.5) * xs.length) / n)] as T,
      );

/** Recodifica una muestra de páginas WebP con cada variante y devuelve las razones medidas. */
export async function measureWebp(
  files: string[],
  base: { quality: number; alphaQuality: number; effort: number },
): Promise<WebpLever> {
  // unos 24 MiB de páginas como mínimo (entre 12 y 60 páginas): las de sprites pesan unos KB
  const sorted = [...files].sort();
  const avg =
    sorted.reduce((n, f) => n + fs.statSync(f).size, 0) /
    Math.max(1, sorted.length);
  const count = Math.min(60, Math.max(12, Math.ceil((24 * MIB) / avg)));
  const sample = evenly(sorted, count);
  let cur = 0;
  const sums = { q85: 0, q80: 0, q80a90: 0, scale1: 0 };
  for (const f of sample) {
    cur += fs.statSync(f).size;
    const { data, info } = await sharp(f)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const raw = {
      raw: { width: info.width, height: info.height, channels: 4 as const },
    };
    const enc = async (
      o: { quality: number; alphaQuality: number },
      scale = false,
    ): Promise<number> => {
      let s = sharp(data, raw);
      if (scale) {
        s = s.resize(
          Math.max(1, Math.round(info.width / 2)),
          Math.max(1, Math.round(info.height / 2)),
          {
            kernel: "lanczos3",
          },
        );
      }
      return (await s.webp({ ...o, effort: base.effort }).toBuffer()).length;
    };
    sums.q85 += await enc({ quality: 85, alphaQuality: base.alphaQuality });
    sums.q80 += await enc({ quality: 80, alphaQuality: base.alphaQuality });
    sums.q80a90 += await enc({ quality: 80, alphaQuality: 90 });
    sums.scale1 += await enc(base, true);
  }
  return {
    sample: { pages: sample.length, bytes: cur },
    ratio: {
      q85: cur === 0 ? 1 : sums.q85 / cur,
      q80: cur === 0 ? 1 : sums.q80 / cur,
      q80a90: cur === 0 ? 1 : sums.q80a90 / cur,
      scale1: cur === 0 ? 1 : sums.scale1 / cur,
    },
  };
}

/** Razón brotli 11 / gzip 9 sobre una muestra de ficheros JSON (o `.json.gz`, que se descomprimen). */
export function measureBrotli(
  files: string[],
  sampleSize = 40,
  storedGzip = false,
): {
  files: number;
  current: number;
  brotli: number;
  gzip9: number;
} {
  const sample = evenly([...files].sort(), sampleSize);
  let current = 0;
  let brotli = 0;
  let gzip9 = 0;
  for (const f of sample) {
    const raw = fs.readFileSync(f);
    const json = f.endsWith(".gz") ? gunzipSync(raw) : raw;
    const gz9 = gzipSync(json, { level: 9 }).length;
    // `current`: tamaño tal como cuenta el presupuesto (los `.gz` y los idiomas, comprimidos; el resto, en crudo)
    current +=
      f.endsWith(".gz") || storedGzip
        ? f.endsWith(".gz")
          ? raw.length
          : gz9
        : raw.length;
    gzip9 += gz9;
    brotli += brotliCompressSync(json, {
      params: {
        [constants.BROTLI_PARAM_QUALITY]: 11,
        [constants.BROTLI_PARAM_LGWIN]: 24,
        [constants.BROTLI_PARAM_SIZE_HINT]: json.length,
      },
    }).length;
  }
  return { files: sample.length, current, brotli, gzip9 };
}

/** Metas de sprites con las pistas idénticas a las de otro fichero (`mats`, `places`, `poses`, `anims`). */
export function duplicateSpriteTracks(paths: PipelinePaths): {
  files: number;
  bytes: number;
} {
  const seen = new Map<string, string>();
  let files = 0;
  let bytes = 0;
  for (const kind of ["sprites", "riders"]) {
    const root = path.join(paths.out, kind);
    if (!fs.existsSync(root)) continue;
    for (const d of fs.readdirSync(root).sort()) {
      const p = path.join(root, d, "meta.json.gz");
      if (!fs.existsSync(p)) continue;
      const m = JSON.parse(
        gunzipSync(fs.readFileSync(p)).toString("utf8"),
      ) as Record<string, unknown>;
      // lo que identifica la pista: todo salvo el nombre, el hash de origen y los atlas
      const { gfxId: _g, sourceSha1: _s, atlases: _a, ...rest } = m;
      const h = sha1(JSON.stringify(rest));
      if (seen.has(h)) {
        files++;
        bytes += fs.statSync(p).size;
      } else seen.set(h, `${kind}/${d}`);
    }
  }
  return { files, bytes };
}

/** Ficheros de mapa con `X` cuyo contenido es idéntico al de su gemelo sin `X` (misma fecha). */
export function duplicateMaps(paths: PipelinePaths): {
  files: number;
  bytes: number;
} {
  const root = path.join(paths.out, "maps");
  if (!fs.existsSync(root)) return { files: 0, bytes: 0 };
  const names = new Set(fs.readdirSync(root));
  let files = 0;
  let bytes = 0;
  for (const n of names) {
    if (!n.endsWith("X.json")) continue;
    const twin = `${n.slice(0, -"X.json".length)}.json`;
    if (!names.has(twin)) continue;
    const a = fs.readFileSync(path.join(root, n), "utf8");
    const b = fs.readFileSync(path.join(root, twin), "utf8");
    // los dos llevan `keyed` distinto: se compara todo lo demás
    const strip = (s: string): string =>
      s
        .replace(/"keyed":(true|false),?/, "")
        .replace(/"encrypted":(true|false),?/, "");
    if (strip(a) === strip(b)) {
      files++;
      bytes += Buffer.byteLength(b);
    }
  }
  return { files, bytes };
}

export interface LeverReport {
  rows: LeverRow[];
  webp: Record<string, WebpLever>;
  brotli: Record<string, ReturnType<typeof measureBrotli>>;
  dedupe: {
    spriteTracks: { files: number; bytes: number };
    maps: { files: number; bytes: number };
    identicalFiles: { files: number; bytes: number };
    /** por categoría de la sanidad: reparto del área de texturas duplicadas */
    textures: Record<
      string,
      { area: number; duplicateArea: number; share: number }
    >;
  };
  seconds: number;
}

/** Categorías del presupuesto y qué páginas WebP y qué JSON las componen. */
const WEBP_DIRS: Record<string, string[]> = {
  sprites: ["sprites", "riders", "creatures", "auras", "accessories"],
  tiles: ["tiles"],
  backgrounds: ["backgrounds"],
  spells: ["spells"],
  icons: ["items", "spellicons", "artworks"],
  demonis: ["demonis"],
};

const WEBP_PARAMS: Record<
  string,
  { quality: number; alphaQuality: number; effort: number }
> = {
  sprites: WEBP_SPRITES,
  tiles: WEBP_TILES,
  backgrounds: { quality: 90, alphaQuality: 100, effort: 6 },
  spells: WEBP_SPRITES,
  icons: { quality: 92, alphaQuality: 100, effort: 6 },
  demonis: { quality: 90, alphaQuality: 100, effort: 6 },
};

export async function measureLevers(
  paths: PipelinePaths,
  budget: BudgetFile,
  opts: {
    /** `duplicateArea` y `area` por categoría de la sanidad */
    textureDup?: Record<string, { area: number; duplicateArea: number }>;
    identicalFiles?: { files: number; bytes: number };
    log?: (m: string) => void;
  } = {},
): Promise<LeverReport> {
  const t0 = Date.now();
  const log = opts.log ?? (() => {});
  const webp: Record<string, WebpLever> = {};
  const rows: LeverRow[] = [];
  const sizeOf = (id: string): number => {
    const c = budget.categories.find((x) => x.id === id);
    return c
      ? c.paths
          .map((p) => folderBytes(path.join(paths.out, p), c.gzip === true))
          .reduce((a, b) => a + b, 0)
      : 0;
  };
  for (const [id, dirs] of Object.entries(WEBP_DIRS)) {
    const files = webpPages(paths, dirs);
    if (files.length === 0) continue;
    log(`palancas: ${id} (${files.length} páginas WebP)`);
    webp[id] = await measureWebp(
      files,
      WEBP_PARAMS[id] as (typeof WEBP_PARAMS)[string],
    );
  }
  const brotli: LeverReport["brotli"] = {};
  const listJson = (dir: string, ext: string): string[] => {
    const abs = path.join(paths.out, dir);
    return fs.existsSync(abs)
      ? [...walk(abs)].filter((f) => f.endsWith(ext))
      : [];
  };
  const spriteMetas = [
    ...listJson("sprites", "meta.json.gz"),
    ...listJson("riders", "meta.json.gz"),
  ];
  brotli.sprites = measureBrotli(spriteMetas, 30);
  brotli.maps = measureBrotli(listJson("maps", ".json"), 200);
  brotli.lang = measureBrotli(listJson("lang", ".json"), 76, true);
  brotli.spells = measureBrotli(
    [...listJson("spells", "meta.json"), ...listJson("spells", "program.json")],
    60,
  );

  const spriteTracks = duplicateSpriteTracks(paths);
  const maps = duplicateMaps(paths);
  const textures: LeverReport["dedupe"]["textures"] = {};
  for (const [c, v] of Object.entries(opts.textureDup ?? {})) {
    textures[c] = { ...v, share: v.area === 0 ? 0 : v.duplicateArea / v.area };
  }

  for (const cat of budget.categories) {
    const bytes = sizeOf(cat.id);
    const dirs = WEBP_DIRS[cat.id] ?? [];
    const pages = dirs.flatMap((d) => webpPages(paths, [d]));
    const webpBytes = pages.reduce((n, f) => n + fs.statSync(f).size, 0);
    const jsonBytes = Math.max(0, bytes - webpBytes);
    const w = webp[cat.id];
    const saving: LeverRow["saving"] = {};
    const notes: string[] = [];
    if (w) {
      saving.q85 = (webpBytes * (1 - w.ratio.q85)) / MIB;
      saving.q80 = (webpBytes * (1 - w.ratio.q80)) / MIB;
      saving.q80a90 = (webpBytes * (1 - w.ratio.q80a90)) / MIB;
      saving.scale1 = (webpBytes * (1 - w.ratio.scale1)) / MIB;
      notes.push(
        `muestra de ${w.sample.pages} páginas (${(w.sample.bytes / MIB).toFixed(1)} MiB)`,
      );
    }
    const b = brotli[cat.id];
    if (b && b.current > 0) {
      saving.brotli = (jsonBytes * (1 - b.brotli / b.current)) / MIB;
      notes.push(
        `brotli 11 sobre ${b.files} ficheros: ${((b.brotli / b.current) * 100).toFixed(0)} % del tamaño actual`,
      );
    }
    if (cat.id === "sprites") {
      saving.dedupe = spriteTracks.bytes / MIB;
      notes.push(
        `${spriteTracks.files} metas con pista idéntica a otra (${(spriteTracks.bytes / MIB).toFixed(1)} MiB)`,
      );
      const t = textures.sprites;
      if (t) {
        const extra = (webpBytes * t.share) / MIB;
        saving.dedupe = (saving.dedupe ?? 0) + extra;
        notes.push(
          `${(t.share * 100).toFixed(0)} % del área de texturas repetida dentro de la categoría (${extra.toFixed(1)} MiB de WebP)`,
        );
      }
    } else if (cat.id === "maps") {
      saving.dedupe = maps.bytes / MIB;
      notes.push(`${maps.files} mapas con X idénticos a su gemelo sin X`);
      // gzip de los JSON de mapa: la palanca real es publicarlos comprimidos
      if (b && b.gzip9 > 0) {
        const raw = jsonBytes;
        const gz =
          raw * (b.gzip9 / measureBrotliRaw(listJson("maps", ".json"), 200));
        notes.push(`gzip 9 deja los mapas en ${(gz / MIB).toFixed(1)} MiB`);
      }
    } else if (textures[cat.id]) {
      const t = textures[cat.id] as { share: number };
      saving.dedupe = (webpBytes * t.share) / MIB;
      notes.push(
        `${(t.share * 100).toFixed(0)} % del área de texturas repetida`,
      );
    }
    rows.push({
      category: cat.id,
      mib: bytes / MIB,
      webpMib: webpBytes / MIB,
      jsonMib: jsonBytes / MIB,
      saving,
      notes,
    });
  }
  return {
    rows,
    webp,
    brotli,
    dedupe: {
      spriteTracks,
      maps,
      identicalFiles: opts.identicalFiles ?? { files: 0, bytes: 0 },
      textures,
    },
    seconds: Math.round((Date.now() - t0) / 1000),
  };
}

/** Bytes sin comprimir de una muestra de ficheros (para pasar de razón a tamaño absoluto). */
function measureBrotliRaw(files: string[], n: number): number {
  return evenly([...files].sort(), n).reduce(
    (s, f) => s + fs.statSync(f).size,
    0,
  );
}

export { toRel };

/**
 * Muestra fija del oráculo FFDec (A §9.2, sprint 10): se genera una vez a partir de las salidas
 * (`pnpm pipeline verify --write-sample`) y se versiona en `tools/pipeline/verify/sample.json`.
 * Elegir con `evenly` sobre listas ordenadas la hace determinista y proporcional por clase.
 */
import fs from "node:fs";
import path from "node:path";

import { PIPELINE_DIR, type PipelinePaths } from "../config";
import { loadCensus } from "../shapes/icon-common";
import { evenly } from "../shapes/review";
import { readSpriteMeta } from "../sprites/packed";
import { sampleAnims, sampleFrames } from "../sprites/review";
import { toRel, walk } from "../util/fs";
import { stableStringifyPretty } from "../util/json";

export interface SpriteSampleItem {
  gfx: number;
  anims: { name: string; frames: number[] }[];
}

export interface OracleSample {
  schema: 1;
  /** escala común de comparación */
  scale: 2;
  sprites: SpriteSampleItem[];
  /** ids de suelo (`3` = `g3`) */
  ground: string[];
  /** ids de objeto (`26` = `o26`) */
  object: string[];
  /** rutas de SVG de `icons/` */
  icons: string[];
  /** rutas de WebP de `artworks/` (ampliación de la revisión: el sprint 07 dejó `big/2720` pendiente) */
  artworks: string[];
}

export const SAMPLE_PATH = path.join(PIPELINE_DIR, "verify", "sample.json");

export function loadSample(file = SAMPLE_PATH): OracleSample {
  return JSON.parse(fs.readFileSync(file, "utf8")) as OracleSample;
}

export function saveSample(s: OracleSample, file = SAMPLE_PATH): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, stableStringifyPretty(s));
}

export const SAMPLE_SIZES = {
  sprites: 50,
  ground: 200,
  object: 200,
  icons: 50,
  artworks: 20,
} as const;

interface TileEntryLite {
  kind: string;
  isBackground?: boolean;
  sizePx: [number, number];
  tex?: string[];
}

/** Lado máximo (px de Flash) de lo que se compara: más grande pesa demasiado en SSIM y raster. */
const MAX_SIDE = 900;

function pickTiles(list: Record<string, TileEntryLite>, n: number): string[] {
  const ids = Object.entries(list)
    .filter(
      ([, e]) =>
        !e.isBackground &&
        e.tex !== undefined &&
        e.tex.length > 0 &&
        e.sizePx[0] <= MAX_SIDE * 2 &&
        e.sizePx[1] <= MAX_SIDE * 2,
    )
    .sort((a, b) =>
      a[1].kind !== b[1].kind
        ? a[1].kind < b[1].kind
          ? -1
          : 1
        : Number(a[0]) - Number(b[0]),
    )
    .map(([id]) => id);
  return evenly(ids, n);
}

/** Orden de las categorías de iconos en la muestra y cuántos de cada una. */
const ICON_PLAN: { prefix: string; n: number }[] = [
  { prefix: "icons/loader/", n: 15 },
  { prefix: "icons/effects/", n: 8 },
  { prefix: "icons/states/", n: 7 },
  { prefix: "icons/", n: 20 },
];

function pickIcons(paths: PipelinePaths, total: number): string[] {
  const root = path.join(paths.out, "icons");
  const all = fs.existsSync(root)
    ? [...walk(root)]
        .map((a) => toRel(a, paths.out))
        .filter((r) => r.endsWith(".svg"))
        .sort()
    : [];
  const taken = new Set<string>();
  const out: string[] = [];
  for (const plan of ICON_PLAN) {
    const pool = all.filter((r) => {
      if (taken.has(r) || !r.startsWith(plan.prefix)) return false;
      // el último grupo son los de carpetas de `clips/` (ni loader, ni efectos, ni estados)
      if (plan.prefix === "icons/") {
        return !/^icons\/(loader|effects|states)\//.test(r);
      }
      // los 4 símbolos de efectos que no son `Icon_<n>` no tienen id numérico
      return !/^icons\/effects\/(times|plus|minus|qte)\.svg$/.test(r);
    });
    for (const r of evenly(pool, plan.n)) {
      taken.add(r);
      out.push(r);
    }
  }
  return out.slice(0, total);
}

/** Genera la muestra a partir de las salidas actuales. */
export function buildSample(paths: PipelinePaths): OracleSample {
  const census = loadCensus(paths);
  const tiles = JSON.parse(
    fs.readFileSync(path.join(paths.out, "tiles", "tiles.json"), "utf8"),
  ) as {
    ground: Record<string, TileEntryLite>;
    object: Record<string, TileEntryLite>;
  };

  const gfxOf = (rel: string): number =>
    Number.parseInt(path.basename(rel, ".swf"), 10);
  const candidates = census.files
    .filter(
      (f) =>
        f.category === "sprite" &&
        !f.excluded &&
        f.sub === "actor" &&
        fs.existsSync(
          path.join(paths.out, "sprites", path.basename(f.path, ".swf")),
        ),
    )
    .sort((a, b) => gfxOf(a.path) - gfxOf(b.path));
  const usable: SpriteSampleItem[] = [];
  for (const f of candidates) {
    const dirName = path.basename(f.path, ".swf");
    // `2720a.swf` conserva el directorio `2720a`; la muestra se refiere a los de dígitos puros
    if (!/^\d+$/.test(dirName)) continue;
    const meta = readSpriteMeta(path.join(paths.out, "sprites", dirName));
    if (meta.mode !== "parts") continue;
    const anims = sampleAnims(meta).slice(0, 3);
    usable.push({
      gfx: Number(dirName),
      anims: anims.map((name) => ({
        name,
        frames: sampleFrames((meta.anims[name] as { frames: number }).frames),
      })),
    });
  }
  const artRoot = path.join(paths.out, "artworks");
  const artworks = fs.existsSync(artRoot)
    ? [...walk(artRoot)]
        .map((a) => toRel(a, paths.out))
        .filter((r) => r.startsWith("artworks/big/") && r.endsWith(".webp"))
        .sort((a, b) => {
          const na = Number.parseInt(path.basename(a), 10);
          const nb = Number.parseInt(path.basename(b), 10);
          return na - nb;
        })
    : [];
  const art = evenly(artworks, SAMPLE_SIZES.artworks - 1);
  // `big/2720` es el caso pendiente del sprint 07: FFDec lo dibuja y arakne no
  if (artworks.includes("artworks/big/2720.webp")) {
    art.push("artworks/big/2720.webp");
  }
  return {
    schema: 1,
    scale: 2,
    // preferencia por los que tienen las tres animaciones de la muestra (estática, andar y ataque)
    sprites: evenly(
      usable.filter((u) => u.anims.length >= 3).length >= SAMPLE_SIZES.sprites
        ? usable.filter((u) => u.anims.length >= 3)
        : usable,
      SAMPLE_SIZES.sprites,
    ),
    ground: pickTiles(tiles.ground, SAMPLE_SIZES.ground),
    object: pickTiles(tiles.object, SAMPLE_SIZES.object),
    icons: pickIcons(paths, SAMPLE_SIZES.icons),
    artworks: [...new Set(art)],
  };
}

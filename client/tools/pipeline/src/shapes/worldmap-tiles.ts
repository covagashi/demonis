import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

import { encodeWebpRaw, WEBP_BACKGROUND } from "../atlas/webp";
import type { PipelinePaths } from "../config";
import { directBitmap } from "../raster/direct";
import { parseSwf } from "../swf/parse";
import { ensureDir } from "../util/fs";
import { stableStringifyPretty } from "../util/json";

/**
 * Etapa `worldmap-tiles` (sprint 63, T7): la imagen del continente del mapa del mundo.
 *
 * El Flash pinta el mapa del mundo con `clips/maps/<superárea>.swf` (`MapExplorer.showMapSuperArea`,
 * `MapExplorer.as:308`): cada export `<tx>_<ty>` es un bitmap de 600 × 345 px con 15 × 15 mapas
 * (`MapNavigator.setMapPosition`, `MapNavigator.as:173-193`), es decir, una imagen pequeña de
 * 40 × 23 px por mapa (`wPage`/`hPage` del clip `UI_MapExplorer`). Esta etapa saca esos bitmaps
 * tal cual de la superárea 0 (el continente, la que dibuja el cliente) a
 * `worldmap/0/<tx>_<ty>.webp`, una vista de conjunto a un cuarto (`overview.webp`) para el zoom
 * lejano sin decodificar las 135 piezas, e `index.json` con la lista de piezas.
 */

/** Mapas por lado de una pieza y píxeles de un mapa a zoom 100 (`MapNavigator.as:173-174`). */
export const TILE_MAPS = 15;
export const MAP_PX: readonly [number, number] = [40, 23];
export const TILE_PX: readonly [number, number] = [
  TILE_MAPS * MAP_PX[0],
  TILE_MAPS * MAP_PX[1],
];
/** Escala de `overview.webp` respecto de las piezas. */
export const OVERVIEW_SCALE = 0.25;
/** Superárea del continente (`selectWorldMap` solo dibuja la 0). */
const SUPERAREA = 0;

/** Índice que lee el cliente (`packages/ui/src/panels/worldMap/tiles.ts`, mismo tipo). */
export interface WorldMapTileIndex {
  v: 1;
  /** Mapas por lado de una pieza. */
  tileMaps: number;
  /** Tamaño de una pieza en píxeles. */
  tilePx: [number, number];
  /** Piezas presentes, `<tx>_<ty>`; las que faltan son mar. */
  tiles: string[];
  overview: {
    /** Pieza de la esquina superior izquierda de la vista de conjunto. */
    x0: number;
    y0: number;
    cols: number;
    rows: number;
    width: number;
    height: number;
  };
}

export interface TileRef {
  name: string;
  tx: number;
  ty: number;
}

/** Exports `<tx>_<ty>` del SWF de la superárea, por filas y después por columnas. */
export function planWorldMapTiles(exportNames: Iterable<string>): TileRef[] {
  const out: TileRef[] = [];
  for (const name of exportNames) {
    const m = /^(-?\d+)_(-?\d+)$/.exec(name);
    if (m === null) continue;
    out.push({ name, tx: Number(m[1]), ty: Number(m[2]) });
  }
  return out.sort((a, b) => a.ty - b.ty || a.tx - b.tx);
}

export interface OverviewLayout {
  x0: number;
  y0: number;
  cols: number;
  rows: number;
  width: number;
  height: number;
  /** Rectángulo de cada pieza en la vista de conjunto (bordes redondeados, sin huecos). */
  places: Map<
    string,
    { left: number; top: number; width: number; height: number }
  >;
}

/** Dónde va cada pieza en la vista de conjunto a escala `scale`. */
export function overviewLayout(
  tiles: readonly TileRef[],
  scale: number,
): OverviewLayout {
  const x0 = Math.min(...tiles.map((t) => t.tx));
  const y0 = Math.min(...tiles.map((t) => t.ty));
  const cols = Math.max(...tiles.map((t) => t.tx)) - x0 + 1;
  const rows = Math.max(...tiles.map((t) => t.ty)) - y0 + 1;
  const w = TILE_PX[0] * scale;
  const h = TILE_PX[1] * scale;
  const places: OverviewLayout["places"] = new Map();
  for (const t of tiles) {
    const left = Math.round((t.tx - x0) * w);
    const top = Math.round((t.ty - y0) * h);
    places.set(t.name, {
      left,
      top,
      width: Math.round((t.tx - x0 + 1) * w) - left,
      height: Math.round((t.ty - y0 + 1) * h) - top,
    });
  }
  return {
    x0,
    y0,
    cols,
    rows,
    width: Math.round(cols * w),
    height: Math.round(rows * h),
    places,
  };
}

export interface WorldMapTilesResult {
  code: number;
  tiles: number;
  errors: string[];
}

export async function stageWorldMapTiles(
  paths: PipelinePaths,
): Promise<WorldMapTilesResult> {
  const rel = `clips/maps/${SUPERAREA}.swf`;
  const sw = parseSwf(fs.readFileSync(path.join(paths.rc, rel)), {
    wantActions: false,
  });
  const outDir = path.join(paths.out, "worldmap", String(SUPERAREA));
  ensureDir(outDir);
  const errors: string[] = [];
  const done: TileRef[] = [];
  const raws = new Map<string, Buffer>();
  for (const tile of planWorldMapTiles(sw.exports.keys())) {
    const ch = sw.characters.get(sw.exports.get(tile.name) ?? -1);
    const bmp =
      ch?.kind === "sprite" ? await directBitmap(sw, ch.sprite) : null;
    if (
      bmp === null ||
      bmp.image.width !== TILE_PX[0] ||
      bmp.image.height !== TILE_PX[1] ||
      bmp.originPx[0] !== 0 ||
      bmp.originPx[1] !== 0
    ) {
      errors.push(
        `${rel}#${tile.name}: no es un bitmap de 600 x 345 en (0, 0)`,
      );
      continue;
    }
    const img = {
      data: bmp.image.rgba,
      width: bmp.image.width,
      height: bmp.image.height,
    };
    fs.writeFileSync(
      path.join(outDir, `${tile.name}.webp`),
      await encodeWebpRaw(img, WEBP_BACKGROUND),
    );
    raws.set(tile.name, bmp.image.rgba);
    done.push(tile);
  }
  if (done.length === 0) {
    console.error(`worldmap-tiles: ${rel} sin piezas`);
    return { code: 1, tiles: 0, errors };
  }

  const layout = overviewLayout(done, OVERVIEW_SCALE);
  const parts = await Promise.all(
    done.map(async (t) => {
      const place = layout.places.get(t.name);
      if (place === undefined) throw new Error(t.name);
      const input = await sharp(raws.get(t.name), {
        raw: { width: TILE_PX[0], height: TILE_PX[1], channels: 4 },
      })
        .resize(place.width, place.height, { fit: "fill", kernel: "lanczos3" })
        .png()
        .toBuffer();
      return { input, left: place.left, top: place.top };
    }),
  );
  const overview = await sharp({
    create: {
      width: layout.width,
      height: layout.height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(parts)
    .webp({ ...WEBP_BACKGROUND })
    .toBuffer();
  fs.writeFileSync(path.join(outDir, "overview.webp"), overview);

  const index: WorldMapTileIndex = {
    v: 1,
    tileMaps: TILE_MAPS,
    tilePx: [TILE_PX[0], TILE_PX[1]],
    tiles: done.map((t) => t.name),
    overview: {
      x0: layout.x0,
      y0: layout.y0,
      cols: layout.cols,
      rows: layout.rows,
      width: layout.width,
      height: layout.height,
    },
  };
  fs.writeFileSync(
    path.join(outDir, "index.json"),
    `${stableStringifyPretty(index)}\n`,
  );
  console.log(
    `worldmap-tiles: ${done.length} piezas y overview ${layout.width}x${layout.height}, ${errors.length} errores`,
  );
  for (const e of errors) console.error(`  error ${e}`);
  return { code: errors.length > 0 ? 1 : 0, tiles: done.length, errors };
}

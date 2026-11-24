import fs from "node:fs";
import path from "node:path";

import type { PipelinePaths } from "../config";
import { toRel, walk } from "../util/fs";
import { stableStringify } from "../util/json";

/**
 * Etapa `asset-indexes` (sprint 37, T4): índices pequeños para no leer de golpe lo que el
 * renderer solo necesitaba para saber qué hay.
 *
 * - `tiles/atlas/index.json`: la imagen, el tamaño y los nombres de textura de cada página de
 *   `tiles/tiles.json` (`atlases`, mismo orden). La `TileLibrary`
 *   (`packages/assets-runtime/src/tiles.ts`) lo lee en lugar de las 747 páginas al arrancar. Tras
 *   `demonis-modern-terrain` (que añade páginas) hay que repetir la etapa; si no coincide con
 *   `atlases`, el runtime lo ignora.
 * - `demonis/achievements/index.json`: los iconos de logros que existen (`{ files: [...] }`,
 *   relativos a `demonis/`), que antes salían del `manifest.json` entero (5,5 MB, y en la web no
 *   se publica).
 *
 * Va en `all` tras `tiles-composed`.
 */

interface AtlasPage {
  frames: Record<string, unknown>;
  meta: { image: string; size?: { w: number; h: number } };
}

export interface TilesIndex {
  v: 1;
  atlases: string[];
  pages: Array<{ image: string; size: [number, number]; frames: string[] }>;
}

export function buildTilesIndex(
  atlases: readonly string[],
  read: (rel: string) => AtlasPage,
): TilesIndex {
  return {
    v: 1,
    atlases: [...atlases],
    pages: atlases.map((rel) => {
      const page = read(rel);
      return {
        image: page.meta.image,
        size: [page.meta.size?.w ?? 0, page.meta.size?.h ?? 0],
        frames: Object.keys(page.frames).sort(),
      };
    }),
  };
}

/**
 * Iconos de `demonis/achievements/` (rutas relativas a `demonis/`, ordenadas). Sin los JSON de la
 * carpeta: el propio índice y los textos de la etapa `demonis-achievements-texts` (sprint 63).
 */
export function achievementIcons(root: string): string[] {
  const dir = path.join(root, "demonis", "achievements");
  if (!fs.existsSync(dir)) return [];
  return [...walk(dir)]
    .map((file) => `achievements/${toRel(file, dir)}`)
    .filter((rel) => !rel.endsWith(".json"))
    .sort();
}

export async function stageAssetIndexes(
  paths: PipelinePaths,
): Promise<{ code: number; pages: number; bytes: number }> {
  const icons = achievementIcons(paths.out);
  if (icons.length > 0) {
    fs.writeFileSync(
      path.join(paths.out, "demonis", "achievements", "index.json"),
      stableStringify({ v: 1, files: icons }),
    );
    console.log(`asset-indexes: ${icons.length} iconos de logros`);
  }
  const tilesFile = path.join(paths.out, "tiles", "tiles.json");
  if (!fs.existsSync(tilesFile)) {
    console.error(
      "asset-indexes: falta tiles/tiles.json (pnpm pipeline shapes-tiles)",
    );
    return { code: 1, pages: 0, bytes: 0 };
  }
  const { atlases } = JSON.parse(fs.readFileSync(tilesFile, "utf8")) as {
    atlases: string[];
  };
  const index = buildTilesIndex(
    atlases,
    (rel) =>
      JSON.parse(
        fs.readFileSync(path.join(paths.out, rel), "utf8"),
      ) as AtlasPage,
  );
  const text = stableStringify(index);
  fs.writeFileSync(path.join(paths.out, "tiles", "atlas", "index.json"), text);
  const frames = index.pages.reduce((n, p) => n + p.frames.length, 0);
  console.log(
    `asset-indexes: ${atlases.length} páginas, ${frames} texturas, ${Buffer.byteLength(text)} bytes`,
  );
  return { code: 0, pages: atlases.length, bytes: Buffer.byteLength(text) };
}

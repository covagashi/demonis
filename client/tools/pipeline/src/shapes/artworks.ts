import fs from "node:fs";
import path from "node:path";

import { encodeWebp, WEBP_ARTWORK } from "../atlas/webp";
import type { CensusFile } from "../census/types";
import type { PipelinePaths } from "../config";
import { writeSources } from "../data/common";
import { rasterize } from "../raster/resvg";
import { ensureDir } from "../util/fs";
import { sha1 } from "../util/hash";
import { exportTimeline } from "../vector/arakne";
import { fixHairlines } from "../vector/hairlines";
import { padToGrid, svgBounds } from "../vector/svg-bounds";
import { SCALE, svgHasContent } from "./common";
import {
  blank,
  type IconStageResult,
  type IconsOpts,
  loadCensus,
  pruneUnlisted,
  selectFiles,
  swfAbs,
} from "./icon-common";
import { addMissingShowFrames } from "./swf-patch";
import {
  dirBytes,
  mb,
  recordWarnings,
  reportStage,
  type ShapeWarning,
} from "./warnings";

/** Lado máximo (px) de un artwork rasterizado: por debajo del límite de 2.048 de la sanidad (9.4). */
export const MAX_ARTWORK_PX = 2047;

/**
 * Escala de rasterizado de un artwork de `w` x `h` px de Flash: `SCALE`, salvo que el lado mayor
 * pase de `MAX_ARTWORK_PX`, y entonces la que lo deja justo en ese lado. Solo la necesitan los 84
 * artworks de `big/2516` a `2706` que dibujan el monstruo enorme y lo encajan en `_mcMask` por
 * código (sprint 10, T5): a escala 2 salían de hasta 7.128x6.420 px.
 */
export function artworkScale(w: number, h: number): number {
  const side = Math.max(w, h);
  return side * SCALE <= MAX_ARTWORK_PX ? SCALE : MAX_ARTWORK_PX / side;
}

/** Etapa `shapes-artworks`: frame 1 de cada artwork a escala 2 (o menos si no cabe), WebP quality 90. */
export async function stageShapesArtworks(
  paths: PipelinePaths,
  opts: IconsOpts,
): Promise<IconStageResult> {
  const census = loadCensus(paths);
  const t0 = Date.now();
  const files = selectFiles(census, (f) => f.category === "artwork", opts);
  const cacheDir = path.join(paths.cache, "arakne");
  const outRoot = path.join(paths.out, "artworks");
  const errors: string[] = [];
  const warnings: ShapeWarning[] = [];
  const sources: Record<string, string> = {};
  const wanted = new Set<string>();
  // por directorio, para que los nombres de salida de arakne no choquen
  const byDir = new Map<string, CensusFile[]>();
  for (const f of files) {
    sources[f.path] = f.sha1;
    const d = path.dirname(f.path);
    byDir.set(d, [...(byDir.get(d) ?? []), f]);
  }
  const cache = path.join(paths.cache, "shapes-artworks");
  ensureDir(cache);
  // formato de la salida: subir al cambiar la escala, el WebP o la regla de nombres
  const tag = "artworks-2";
  let count = 0;
  for (const [dir, group] of byDir) {
    // sprites sin ShowFrame (`swf/showframe.ts`): arakne lee una copia corregida del SWF
    const input = new Map<string, string>();
    for (const f of group) {
      const abs = swfAbs(paths, f.path);
      const fix = addMissingShowFrames(fs.readFileSync(abs));
      if (!fix) {
        input.set(abs, abs);
        continue;
      }
      const copy = path.join(cache, "showframe", ...f.path.split("/"));
      ensureDir(path.dirname(copy));
      if (!fs.existsSync(copy) || !fs.readFileSync(copy).equals(fix.swf)) {
        fs.writeFileSync(copy, fix.swf);
      }
      input.set(abs, copy);
    }
    const exported = await exportTimeline([...input.values()], cacheDir);
    const svgs = new Map<string, string | null>();
    for (const [abs, used] of input) svgs.set(abs, exported.get(used) ?? null);
    for (const f of group) {
      const rel = path
        .relative("clips/artworks", f.path)
        .split(path.sep)
        .join("/");
      const out = `artworks/${rel.slice(0, rel.length - path.extname(rel).length)}.webp`;
      wanted.add(out);
      const outAbs = path.join(paths.out, ...out.split("/"));
      const patched =
        input.get(swfAbs(paths, f.path)) !== swfAbs(paths, f.path);
      const stamp = path.join(
        cache,
        `${sha1(`${tag}:${f.sha1}${patched ? ":showframe-2" : ""}`)}.ok`,
      );
      if (fs.existsSync(outAbs) && fs.existsSync(stamp)) {
        count++;
        continue;
      }
      const svg = svgs.get(swfAbs(paths, f.path)) ?? null;
      if (!svg || !svgHasContent(svg)) {
        warnings.push({
          stage: "shapes-artworks",
          texture: out,
          symbol: dir,
          rule: svg ? "emptyArtwork" : "noSvg",
          detail: `${f.path}: ${svg ? "el frame 1 no dibuja nada" : "arakne no produjo SVG"}`,
        });
        // cuadro transparente para conservar el id (una salida por SWF)
        ensureDir(path.dirname(outAbs));
        fs.writeFileSync(
          outAbs,
          await encodeWebp(await blank(1), WEBP_ARTWORK),
        );
        count++;
        continue;
      }
      try {
        if (process.env.DC_TRACE)
          fs.appendFileSync(
            process.env.DC_TRACE,
            `${f.path}
`,
          );
        const b = svgBounds(svg);
        const scale = artworkScale(b.width, b.height);
        const padded = padToGrid(fixHairlines(svg, scale), scale);
        const png = rasterize(padded.svg, scale).png;
        ensureDir(path.dirname(outAbs));
        fs.writeFileSync(outAbs, await encodeWebp(png, WEBP_ARTWORK));
        fs.writeFileSync(stamp, "");
        count++;
      } catch (e) {
        errors.push(`${f.path}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }
  if (opts.only === undefined && opts.limit === undefined) {
    pruneUnlisted(outRoot, "artworks", wanted, ".webp");
  }
  writeSources(path.join(paths.cache, "shapes-artworks"), sources);
  const unknown = recordWarnings(paths, "shapes-artworks", warnings);
  reportStage(
    paths,
    "shapes-artworks",
    `shapes-artworks: ${count} de ${files.length} artworks, ${errors.length} errores, ${warnings.length} avisos (${unknown.length} sin explicar), ${((Date.now() - t0) / 1000).toFixed(0)} s`,
    [`salida: ${mb(dirBytes(outRoot))}`],
  );
  for (const e of errors.slice(0, 10)) console.error(`  ${e}`);
  for (const w of unknown.slice(0, 10))
    console.error(`  aviso ${w.rule}: ${w.detail}`);
  return {
    code: errors.length > 0 || unknown.length > 0 ? 1 : 0,
    count,
    icons: 0,
    errors,
    warnings,
  };
}

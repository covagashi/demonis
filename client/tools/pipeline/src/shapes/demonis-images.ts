import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

import type { AtlasInput } from "../atlas/pack";
import { encodeWebp, WEBP_ARTWORK } from "../atlas/webp";
import type { PipelinePaths } from "../config";
import { writeSources } from "../data/common";
import { ensureDir, globToRegExp, toRel, walk } from "../util/fs";
import { sha1, sha1File } from "../util/hash";
import { exportTimeline } from "../vector/arakne";
import { writeAtlas } from "./atlas-build";
import {
  blank,
  fitSquare,
  type IconStageResult,
  type IconsOpts,
  renderIconPng,
} from "./icon-common";
import {
  dirBytes,
  mb,
  recordWarnings,
  reportStage,
  type ShapeWarning,
} from "./warnings";

/** Lado de los iconos de logros (sprint 07: 128 px, como los objetos). */
const ACHIEVEMENT_SIZE = 128;

export interface DemonisPlan {
  /** PNG/JPG convertidos 1:1 a WebP: ruta relativa a `demonis/` */
  images: string[];
  /** retratos del bestiario (van al atlas) */
  portraits: string[];
  /** SVG copiados sin tocar */
  svgs: string[];
  /** SWF de logros */
  achievements: string[];
}

/** Clasifica los ficheros de `RC/demonis` según la tabla "Imágenes propias de Demonis". */
export function planDemonis(files: string[]): DemonisPlan {
  const plan: DemonisPlan = {
    images: [],
    portraits: [],
    svgs: [],
    achievements: [],
  };
  for (const rel of files) {
    const lower = rel.toLowerCase();
    if (/^bestiary\/portraits\/[^/]+\.png$/.test(lower))
      plan.portraits.push(rel);
    else if (/\.(png|jpe?g)$/.test(lower)) plan.images.push(rel);
    else if (lower.endsWith(".svg")) plan.svgs.push(rel);
    else if (/^achievements\/.+\.swf$/.test(lower)) plan.achievements.push(rel);
  }
  for (const l of Object.values(plan)) l.sort();
  return plan;
}

/**
 * Imágenes que el cliente usa reducidas (alto en px; el ancho sigue la proporción). Sprint 29,
 * T8 (ampliación de C6): el logo de archimonstruo (1095x1437, 1 MB) va sobre la cabeza del grupo.
 */
export const DEMONIS_RESIZED: Readonly<Record<string, { height: number }>> = {
  "archimonstre.png": { height: 96 },
};

/** PNG o JPG de `demonis/` convertido a WebP, reducido si está en `DEMONIS_RESIZED`. */
export async function demonisImageWebp(
  rel: string,
  input: Buffer,
): Promise<Buffer> {
  const resize = DEMONIS_RESIZED[rel];
  const source =
    resize === undefined
      ? input
      : await sharp(input)
          .resize({ height: resize.height, fit: "inside" })
          .png()
          .toBuffer();
  return encodeWebp(source, WEBP_ARTWORK);
}

const webpName = (rel: string): string =>
  rel.replace(/\.(png|jpe?g)$/i, ".webp");

/** Etapa `shapes-demonis`: imágenes propias de Demonis a WebP, retratos en atlas y logros a 128 px. */
export async function stageShapesDemonis(
  paths: PipelinePaths,
  opts: IconsOpts,
): Promise<
  IconStageResult & { portraits: number; images: number; achievements: number }
> {
  const t0 = Date.now();
  const root = path.join(paths.rc, "demonis");
  const re = opts.only ? globToRegExp(opts.only) : null;
  let all = [...walk(root)].map((a) => toRel(a, root));
  if (re) all = all.filter((r) => re.test(`demonis/${r}`));
  const plan = planDemonis(all);
  if (opts.limit !== undefined) {
    plan.images = plan.images.slice(0, opts.limit);
    plan.portraits = plan.portraits.slice(0, opts.limit);
    plan.achievements = plan.achievements.slice(0, opts.limit);
  }
  const outRoot = path.join(paths.out, "demonis");
  const errors: string[] = [];
  const warnings: ShapeWarning[] = [];
  const sources: Record<string, string> = {};
  const cache = path.join(paths.cache, "shapes-demonis");
  ensureDir(cache);
  // formato de la salida: subir al cambiar el WebP o la regla de nombres
  const tag = "demonis-1";
  const wanted = new Set<string>();

  // 1) PNG/JPG -> WebP con el mismo tamaño (salvo `DEMONIS_RESIZED`)
  let images = 0;
  for (const rel of plan.images) {
    const abs = path.join(root, ...rel.split("/"));
    const sha = await sha1File(abs);
    sources[`demonis/${rel}`] = sha;
    const out = webpName(rel);
    wanted.add(out);
    const outAbs = path.join(outRoot, ...out.split("/"));
    const resized = DEMONIS_RESIZED[rel];
    const key = resized === undefined ? rel : `${rel}:h${resized.height}`;
    const stamp = path.join(cache, `${sha1(`${tag}:${key}:${sha}`)}.ok`);
    if (fs.existsSync(outAbs) && fs.existsSync(stamp)) {
      images++;
      continue;
    }
    try {
      ensureDir(path.dirname(outAbs));
      fs.writeFileSync(
        outAbs,
        await demonisImageWebp(rel, fs.readFileSync(abs)),
      );
      fs.writeFileSync(stamp, "");
      images++;
    } catch (e) {
      errors.push(
        `demonis/${rel}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  // 2) SVG sin tocar
  for (const rel of plan.svgs) {
    const abs = path.join(root, ...rel.split("/"));
    sources[`demonis/${rel}`] = await sha1File(abs);
    wanted.add(rel);
    const outAbs = path.join(outRoot, ...rel.split("/"));
    ensureDir(path.dirname(outAbs));
    fs.copyFileSync(abs, outAbs);
  }

  // 3) retratos del bestiario: atlas (pueden ser varias páginas de 4096x4096)
  const portraitInputs: AtlasInput[] = [];
  for (const rel of plan.portraits) {
    const abs = path.join(root, ...rel.split("/"));
    const sha = await sha1File(abs);
    sources[`demonis/${rel}`] = sha;
    const meta = await sharp(abs).metadata();
    const name = path.basename(rel, path.extname(rel));
    portraitInputs.push({
      name,
      width: meta.width ?? 0,
      height: meta.height ?? 0,
      anchor: { x: 0.5, y: 0.5 },
      fp: sha,
      load: async () => sharp(abs).png().toBuffer(),
    });
  }
  let portraitPages = 0;
  if (portraitInputs.length > 0) {
    const r = await writeAtlas({
      outDir: path.join(outRoot, "bestiary"),
      baseName: "portraits",
      inputs: portraitInputs,
      webp: { quality: 90, alphaQuality: 100, effort: 4 },
      cacheDir: path.join(cache, "atlas"),
      scale: "1",
      tag,
    });
    portraitPages = r.pages;
  }

  // 4) logros: SWF -> icono de 128 px
  const achievementDir = path.join(paths.cache, "arakne");
  const byDir = new Map<string, string[]>();
  for (const rel of plan.achievements) {
    const abs = path.join(root, ...rel.split("/"));
    byDir.set(path.dirname(abs), [
      ...(byDir.get(path.dirname(abs)) ?? []),
      abs,
    ]);
  }
  let achievements = 0;
  for (const group of byDir.values()) {
    const svgs = await exportTimeline(group, achievementDir);
    for (const abs of group) {
      const rel = toRel(abs, root);
      sources[`demonis/${rel}`] = await sha1File(abs);
      let out = rel.replace(/\.swf$/i, ".webp");
      // un PNG con el mismo nombre ya ocupa esa salida (achievements/artworks/N.png)
      if (wanted.has(out)) out = out.replace(/\.webp$/, "-icon.webp");
      wanted.add(out);
      const svg = svgs.get(abs) ?? null;
      let png: Buffer | null = null;
      try {
        png = svg ? await renderIconPng(svg) : null;
      } catch (e) {
        errors.push(
          `demonis/${rel}: ${e instanceof Error ? e.message : String(e)}`,
        );
        continue;
      }
      if (!png) {
        warnings.push({
          stage: "shapes-demonis",
          texture: `demonis/${out}`,
          symbol: "demonis/achievements",
          rule: svg ? "emptyIcon" : "noSvg",
          detail: `demonis/${rel}: ${svg ? "el frame 1 no dibuja nada" : "arakne no produjo SVG"}`,
        });
      }
      const outAbs = path.join(outRoot, ...out.split("/"));
      ensureDir(path.dirname(outAbs));
      const fitted = png
        ? await fitSquare(png, ACHIEVEMENT_SIZE)
        : await blank(ACHIEVEMENT_SIZE);
      fs.writeFileSync(outAbs, await encodeWebp(fitted, WEBP_ARTWORK));
      achievements++;
    }
  }

  writeSources(cache, sources);
  const unknown = recordWarnings(paths, "shapes-demonis", warnings);
  reportStage(
    paths,
    "shapes-demonis",
    `shapes-demonis: ${images} imágenes, ${plan.portraits.length} retratos en ${portraitPages} páginas, ${plan.svgs.length} svg, ${achievements} logros, ${errors.length} errores, ${warnings.length} avisos (${unknown.length} sin explicar), ${((Date.now() - t0) / 1000).toFixed(0)} s`,
    [`salida: ${mb(dirBytes(outRoot))}`],
  );
  for (const e of errors.slice(0, 10)) console.error(`  ${e}`);
  for (const w of unknown.slice(0, 10))
    console.error(`  aviso ${w.rule}: ${w.detail}`);
  return {
    code: errors.length > 0 || unknown.length > 0 ? 1 : 0,
    count: images + plan.svgs.length + achievements,
    icons: 0,
    errors,
    warnings,
    portraits: plan.portraits.length,
    images,
    achievements,
  };
}

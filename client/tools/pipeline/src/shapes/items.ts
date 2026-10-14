import path from "node:path";

import type { AtlasInput } from "../atlas/pack";
import type { CensusFile } from "../census/types";
import type { PipelinePaths } from "../config";
import { writeSources } from "../data/common";
import { exportTimeline } from "../vector/arakne";
import { writeAtlas } from "./atlas-build";
import { shapesCacheTag } from "./common";
import {
  blank,
  fitSquare,
  ICON_SIZES,
  type IconStageResult,
  type IconsOpts,
  loadCensus,
  renderIconPng,
  selectFiles,
  stem,
  swfAbs,
  WEBP_ICONS,
} from "./icon-common";
import {
  dirBytes,
  mb,
  recordWarnings,
  reportStage,
  type ShapeWarning,
} from "./warnings";

interface IconGroup {
  /** `items/15` o `spellicons/up` */
  outBase: string;
  files: CensusFile[];
}

/**
 * Iconos de objeto y de hechizo: por grupo, un atlas a 64 y otro a 128 px
 * (`<grupo>-64.webp/.json`, `<grupo>-128.webp/.json`), frame 1 de la raíz encajado y centrado
 * en un cuadrado, textura `<gfx>`.
 */
async function iconAtlases(
  paths: PipelinePaths,
  stage: string,
  groups: IconGroup[],
): Promise<{
  icons: number;
  files: number;
  errors: string[];
  warnings: ShapeWarning[];
  sources: Record<string, string>;
}> {
  const cacheDir = path.join(paths.cache, "arakne");
  const atlasCache = path.join(paths.cache, stage, "atlas");
  const tag = shapesCacheTag([
    "shapes/icons.ts",
    "shapes/atlas-build.ts",
    "atlas/pack.ts",
    "atlas/pixi-sheet.ts",
    "atlas/webp.ts",
  ]);
  const errors: string[] = [];
  const warnings: ShapeWarning[] = [];
  const sources: Record<string, string> = {};
  let icons = 0;
  let files = 0;
  for (const g of groups) {
    const abs = g.files.map((f) => swfAbs(paths, f.path));
    for (const f of g.files) sources[f.path] = f.sha1;
    const svgs = await exportTimeline(abs, cacheDir);
    const inputs: Record<number, AtlasInput[]> = { 64: [], 128: [] };
    for (const f of g.files) {
      const name = stem(f.path);
      const svg = svgs.get(swfAbs(paths, f.path)) ?? null;
      let png: Buffer | null = null;
      if (svg) {
        try {
          png = await renderIconPng(svg);
        } catch (e) {
          errors.push(
            `${f.path}: ${e instanceof Error ? e.message : String(e)}`,
          );
        }
      }
      if (!png) {
        warnings.push({
          stage,
          texture: `${g.outBase}/${name}`,
          symbol: g.outBase,
          rule: svg ? "emptyIcon" : "noSvg",
          detail: `${f.path}: ${svg ? "el frame 1 no dibuja nada" : "arakne no produjo SVG"}`,
        });
      }
      for (const size of ICON_SIZES) {
        inputs[size]?.push({
          name,
          png: png ? await fitSquare(png, size) : await blank(size),
          width: size,
          height: size,
          anchor: { x: 0.5, y: 0.5 },
        });
      }
      icons++;
    }
    for (const size of ICON_SIZES) {
      const r = await writeAtlas({
        outDir: path.join(paths.out, path.dirname(g.outBase)),
        baseName: `${path.basename(g.outBase)}-${size}`,
        inputs: inputs[size] ?? [],
        webp: WEBP_ICONS,
        cacheDir: atlasCache,
        scale: "1",
        tag,
        singlePage: true,
      });
      files += r.pages * 2;
    }
  }
  return { icons, files, errors, warnings, sources };
}

/** Etapa `shapes-items`: iconos de objeto (6.899) y de hechizo (675 `up` y 3 `back`). */
export async function stageShapesItems(
  paths: PipelinePaths,
  opts: IconsOpts,
): Promise<IconStageResult> {
  const census = loadCensus(paths);
  const t0 = Date.now();
  const groups: IconGroup[] = [];
  const items = selectFiles(census, (f) => f.category === "item", opts);
  const byType = new Map<string, CensusFile[]>();
  for (const f of items) {
    byType.set(f.sub, [...(byType.get(f.sub) ?? []), f]);
  }
  for (const [type, files] of [...byType.entries()].sort(
    (a, b) => Number(a[0]) - Number(b[0]),
  )) {
    groups.push({ outBase: `items/${type}`, files });
  }
  const spells = selectFiles(census, (f) => f.category === "spellIcon", opts);
  for (const sub of ["up", "back"]) {
    const files = spells.filter((f) => f.sub === sub);
    if (files.length > 0) groups.push({ outBase: `spellicons/${sub}`, files });
  }
  const r = await iconAtlases(paths, "shapes-items", groups);
  writeSources(path.join(paths.cache, "shapes-items"), r.sources);
  const unknown = recordWarnings(paths, "shapes-items", r.warnings);
  reportStage(
    paths,
    "shapes-items",
    `shapes-items: ${r.icons} iconos en ${groups.length} grupos (x2 tamaños), ${r.errors.length} errores, ${r.warnings.length} avisos (${unknown.length} sin explicar), ${((Date.now() - t0) / 1000).toFixed(0)} s`,
    [
      `salida: ${mb(dirBytes(path.join(paths.out, "items")))} en items/, ${mb(dirBytes(path.join(paths.out, "spellicons")))} en spellicons/`,
    ],
  );
  for (const e of r.errors.slice(0, 10)) console.error(`  ${e}`);
  for (const w of unknown.slice(0, 10))
    console.error(`  aviso ${w.rule}: ${w.detail}`);
  return {
    code: r.errors.length > 0 || unknown.length > 0 ? 1 : 0,
    count: r.files,
    icons: r.icons,
    itemIcons: items.length,
    errors: r.errors,
    warnings: r.warnings,
  };
}

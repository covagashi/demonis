import fs from "node:fs";
import path from "node:path";
import { optimize } from "svgo";

import type { CensusFile } from "../census/types";
import type { PipelinePaths } from "../config";
import { writeSources } from "../data/common";
import { parseSwf } from "../swf/parse";
import { ensureDir, globToRegExp } from "../util/fs";
import { sha1 } from "../util/hash";
import { exportSymbols, exportTimeline } from "../vector/arakne";
import { fixHairlines } from "../vector/hairlines";
import { svgBounds } from "../vector/svg-bounds";
import { SCALE, svgHasContent } from "./common";
import {
  type IconStageResult,
  type IconsOpts,
  loadCensus,
  pruneUnlisted,
  selectFiles,
  swfAbs,
} from "./icon-common";
import {
  dirBytes,
  mb,
  recordWarnings,
  reportStage,
  type ShapeWarning,
} from "./warnings";

/**
 * SVG de icono listo para la UI: trazos finos corregidos a escala 2, `viewBox` (para que
 * escale con CSS) y svgo con los ids prefijados (varios iconos conviven en el mismo DOM).
 */
export function optimizeIconSvg(svg: string, id: string): string {
  let s = fixHairlines(svg, SCALE);
  const b = svgBounds(s);
  if (!/<svg\b[^>]*\sviewBox=/.test(s)) {
    s = s.replace(/<svg\b/, `<svg viewBox="0 0 ${b.width} ${b.height}"`);
  }
  const prefix = id.replace(/[^A-Za-z0-9_-]/g, "_");
  return optimize(s, {
    multipass: true,
    plugins: [
      "preset-default",
      { name: "prefixIds", params: { prefix, delim: "-" } },
    ],
  }).data;
}

interface SvgJob {
  /** salida relativa a `OUT` (`icons/effects/12.svg`) */
  out: string;
  svg: string | null;
  source: string;
}

async function writeSvgJobs(
  paths: PipelinePaths,
  stage: string,
  jobs: SvgJob[],
  warnings: ShapeWarning[],
  errors: string[],
): Promise<number> {
  let n = 0;
  for (const j of jobs) {
    if (!j.svg || !svgHasContent(j.svg)) {
      warnings.push({
        stage,
        texture: j.out,
        symbol: path.dirname(j.out),
        rule: j.svg ? "emptyIcon" : "noSvg",
        detail: `${j.source}: ${j.svg ? "no dibuja nada" : "arakne no produjo SVG"}`,
      });
      continue;
    }
    try {
      const out = path.join(paths.out, ...j.out.split("/"));
      ensureDir(path.dirname(out));
      fs.writeFileSync(out, optimizeIconSvg(j.svg, j.out));
      n++;
    } catch (e) {
      errors.push(`${j.out}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return n;
}

/** Exports de `loader.swf` que son iconos de UI: `/Icon/` o `/^Flag/`, sin las pantallas `UI_` ni las clases de AS (`__Packages.*`). */
export function loaderIconNames(exports: Iterable<string>): string[] {
  return [...exports]
    .filter(
      (n) =>
        (/Icon/.test(n) || /^Flag/.test(n)) &&
        !/^UI/.test(n) &&
        !/^__Packages/.test(n),
    )
    .sort();
}

/** Nombre de fichero de los 4 iconos de efecto que no son `Icon_<n>` (los símbolos no valen en un nombre de fichero). */
const EFFECT_EXTRA: Record<string, string> = {
  "Icon*": "times",
  "Icon+": "plus",
  "icon-": "minus",
  IconQte: "qte",
};

/** Los 42 exports de `effectsicons.swf`: `Icon_<n>` (38) y `Icon*`, `Icon+`, `icon-`, `IconQte`. */
export function effectIconNames(
  names: string[],
): { name: string; out: string }[] {
  const numbered = names
    .map((n) => /^Icon_(\d+)$/.exec(n))
    .filter((m): m is RegExpExecArray => m !== null)
    .sort((a, b) => Number(a[1]) - Number(b[1]))
    .map((m) => ({ name: m[0], out: `icons/effects/${m[1]}.svg` }));
  const extra = Object.keys(EFFECT_EXTRA)
    .filter((n) => names.includes(n))
    .map((n) => ({ name: n, out: `icons/effects/${EFFECT_EXTRA[n]}.svg` }));
  return [...numbered, ...extra];
}

/** Carpetas de `clips/` cuyos SWF se exportan como SVG tal cual. */
export const SVG_FOLDERS = [
  "smileys",
  "emotes",
  "alignments",
  "emblems",
  "jobs",
  "challenges",
  "points",
  "gifts",
  "evenementials",
  "extra",
] as const;

/** Etapa `shapes-icons`: iconos de UI en SVG (loader, efectos, estados y carpetas de `clips/`). */
export async function stageShapesIcons(
  paths: PipelinePaths,
  opts: IconsOpts,
): Promise<IconStageResult> {
  const census = loadCensus(paths);
  const t0 = Date.now();
  const errors: string[] = [];
  const warnings: ShapeWarning[] = [];
  const sources: Record<string, string> = {};
  const cacheDir = path.join(paths.cache, "arakne");
  const jobs: SvgJob[] = [];
  const re = opts.only ? globToRegExp(opts.only) : null;
  const want = (rel: string): boolean => !re || re.test(rel);

  // loader.swf, effectsicons.swf y statesicons.swf: por nombre de export
  const exportSets: {
    rel: string;
    pick: (names: string[]) => { name: string; out: string }[];
  }[] = [
    {
      rel: "loader.swf",
      pick: (names) =>
        loaderIconNames(names).map((n) => ({
          name: n,
          out: `icons/loader/${n}.svg`,
        })),
    },
    {
      rel: "clips/effectsicons.swf",
      pick: (names) => effectIconNames(names),
    },
    {
      rel: "clips/statesicons.swf",
      pick: (names) =>
        names
          .map((n) => /^State_(\d+)$/.exec(n))
          .filter((m): m is RegExpExecArray => m !== null)
          .sort((a, b) => Number(a[1]) - Number(b[1]))
          .map((m) => ({ name: m[0], out: `icons/states/${m[1]}.svg` })),
    },
    {
      // Sprint 52 (H63): iconos de los lugares del mapa del mundo y del plano de mazmorra
      // (`MAP_HINTS_FILE`, `dofus/Constants.as:115`): un export por gfx del lang `hints` (`HI[].g`)
      // y de `dungeons` (`DU[].m[].i`, 900 a 908).
      rel: "clips/maps/hints.swf",
      pick: (names) =>
        names
          .filter((n) => /^\d+$/.test(n))
          .sort((a, b) => Number(a) - Number(b))
          .map((n) => ({ name: n, out: `icons/hints/${n}.svg` })),
    },
  ];
  for (const set of exportSets) {
    if (!want(set.rel)) continue;
    const abs = swfAbs(paths, set.rel);
    const raw = fs.readFileSync(abs);
    sources[set.rel] = sha1(raw);
    const sw = parseSwf(raw, { wantActions: false });
    let picked = set.pick([...sw.exports.keys()]);
    if (opts.limit !== undefined) picked = picked.slice(0, opts.limit);
    // un nombre con símbolos (`Icon*`) no sirve como nombre de fichero de salida de arakne:
    // esos se piden por id de carácter
    const plain = picked.filter((p) => !/[^\w.-]/.test(p.name));
    const odd = picked.filter((p) => /[^\w.-]/.test(p.name));
    const svgs = await exportSymbols(
      abs,
      plain.map((p) => p.name),
      { frames: [1], allowMissing: true },
      cacheDir,
    );
    const oddSvgs = await exportSymbols(
      abs,
      odd.map((p) => String(sw.exports.get(p.name))),
      { frames: [1], allowMissing: true, by: "character" },
      cacheDir,
    );
    for (const p of picked) {
      const svg = /[^\w.-]/.test(p.name)
        ? oddSvgs.get(String(sw.exports.get(p.name)))
        : svgs.get(p.name);
      jobs.push({
        out: p.out,
        svg: svg?.[0] ?? null,
        source: `${set.rel}#${p.name}`,
      });
    }
  }

  // carpetas de clips/: frame 1 de la raíz de cada SWF
  const folderFiles = selectFiles(
    census,
    (f) =>
      f.category === "ui" &&
      (SVG_FOLDERS as readonly string[]).some((d) =>
        f.path.startsWith(`clips/${d}/`),
      ),
    opts,
  );
  const byDir = new Map<string, CensusFile[]>();
  for (const f of folderFiles) {
    sources[f.path] = f.sha1;
    const d = path.dirname(f.path);
    byDir.set(d, [...(byDir.get(d) ?? []), f]);
  }
  for (const group of byDir.values()) {
    const svgs = await exportTimeline(
      group.map((f) => swfAbs(paths, f.path)),
      cacheDir,
    );
    for (const f of group) {
      const rel = f.path.slice(
        "clips/".length,
        f.path.length - path.extname(f.path).length,
      );
      jobs.push({
        out: `icons/${rel}.svg`,
        svg: svgs.get(swfAbs(paths, f.path)) ?? null,
        source: f.path,
      });
    }
  }

  // Sprint 50 (T5): espadas de las peleas del mapa (`clips/sprites/0.swf` a `8.swf`,
  // `CHALLENGE_CLIP_FILE_*` de `dofus/Constants.as:125-133`) y la bandera de la casilla marcada
  // (`clips/flag.swf`, `Game.as:onFlag`): frame 1 de la raíz, como las carpetas.
  const battlefield = selectFiles(
    census,
    (f) =>
      /^clips\/sprites\/[0-8]\.swf$/.test(f.path) ||
      f.path === "clips/flag.swf",
    opts,
  );
  if (battlefield.length > 0) {
    for (const f of battlefield) sources[f.path] = f.sha1;
    const sprites = battlefield.filter((f) => f.path !== "clips/flag.swf");
    const flag = battlefield.filter((f) => f.path === "clips/flag.swf");
    for (const group of [sprites, flag]) {
      if (group.length === 0) continue;
      const svgs = await exportTimeline(
        group.map((f) => swfAbs(paths, f.path)),
        cacheDir,
      );
      for (const f of group) {
        jobs.push({
          out:
            f.path === "clips/flag.swf"
              ? "icons/fights/flag.svg"
              : `icons/fights/${path.basename(f.path, ".swf")}.svg`,
          svg: svgs.get(swfAbs(paths, f.path)) ?? null,
          source: f.path,
        });
      }
    }
  }

  const count = await writeSvgJobs(
    paths,
    "shapes-icons",
    jobs,
    warnings,
    errors,
  );
  const wanted = new Set(jobs.map((j) => j.out));
  if (opts.only === undefined && opts.limit === undefined) {
    pruneUnlisted(path.join(paths.out, "icons"), "icons", wanted, ".svg");
  }
  writeSources(path.join(paths.cache, "shapes-icons"), sources);
  const unknown = recordWarnings(paths, "shapes-icons", warnings);
  reportStage(
    paths,
    "shapes-icons",
    `shapes-icons: ${count} SVG, ${errors.length} errores, ${warnings.length} avisos (${unknown.length} sin explicar), ${((Date.now() - t0) / 1000).toFixed(0)} s`,
    [`salida: ${mb(dirBytes(path.join(paths.out, "icons")))}`],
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

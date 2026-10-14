/**
 * Modelo de un fichero de sprites: animaciones publicadas y sublíneas de tiempo, con su
 * aplanado (T2), sus anotaciones y su alcanzabilidad (T3). Lo consumen T4/T5 (texturas),
 * T7 (etapa) y los tests de cobertura.
 */
import type { SwfFile } from "../swf/types";
import { annotateTimeline } from "./annotate";
import {
  flattenAnim,
  flattenTimeline,
  listAnimExports,
  roundMatrix,
} from "./flatten";
import { analyzeTimeline, clipActionReasons } from "./reach";
import {
  type AnimExport,
  type Annotations,
  type FlatTimeline,
  ROOT_ANIM,
  type SpecialReason,
  type SpriteWarning,
  type TimelineAnalysis,
} from "./types";

export interface TimelineModel {
  /** línea de tiempo aplanada, recortada a los frames alcanzables (`analysis.frames`) */
  flat: FlatTimeline;
  analysis: TimelineAnalysis;
  annotations: Annotations;
}

export interface AnimModel extends TimelineModel {
  /** nombre del export (o `_root` en las auras) */
  name: string;
  exp: AnimExport | null;
  parentIsExport: boolean;
  /** transformación raíz (envoltorios colapsados) */
  root: { m: [number, number, number, number, number, number] };
  /** profundidades de los envoltorios colapsados ("" si no hay) */
  wrapPath: string;
  /** id de carácter del export (0 en las auras) */
  exportId: number;
  /** un envoltorio colapsado lleva filtros o mezcla (revisión T8) */
  wrapFilters?: true;
}

export interface FileModel {
  anims: Map<string, AnimModel>;
  /** sublíneas de tiempo, por id de carácter */
  subs: Map<number, TimelineModel>;
  /** ids de las líneas de tiempo publicadas (0 = raíz del SWF) */
  published: Set<number>;
  warnings: SpriteWarning[];
  reasons: Set<SpecialReason>;
}

/** Avisos y motivos `special` de un modelo, sin duplicados. */
function pushWarnings(into: SpriteWarning[], from: SpriteWarning[]): void {
  const seen = new Set(
    into.map((w) => `${w.code}|${w.anim ?? ""}|${w.detail}`),
  );
  for (const w of from) {
    const k = `${w.code}|${w.anim ?? ""}|${w.detail}`;
    if (seen.has(k)) continue;
    seen.add(k);
    into.push(w);
  }
}

function trim(flat: FlatTimeline, frames: number): void {
  flat.frames = flat.frames.slice(0, frames);
}

/**
 * Procesa una animación: aplana, analiza y anota. Devuelve también las sublíneas de tiempo
 * (ids) que cuelgan de ella en los frames alcanzables.
 */
export function buildAnim(
  swf: SwfFile,
  file: string,
  exportName: string,
  exp: AnimExport | null,
  opts: { spell?: boolean } = {},
): AnimModel {
  const flat =
    exportName === ROOT_ANIM
      ? {
          ...flattenTimeline(swf, 0),
          exportName,
          exportId: 0,
          root: { m: roundMatrix([1, 0, 0, 1, 0, 0]) },
          parentIsExport: false,
          wrapPath: "",
        }
      : flattenAnim(swf, exportName);
  const parentIsExport = flat.parentIsExport;
  const analysis = analyzeTimeline(swf, flat, {
    parentIsExport,
    file,
    ...(opts.spell ? { spell: true } : {}),
  });
  trim(flat, analysis.frames);
  const annotations = annotateTimeline(swf, flat, file);
  return {
    flat,
    analysis,
    annotations,
    name: exportName,
    exp,
    parentIsExport,
    root: { m: flat.root.m },
    wrapPath: flat.wrapPath,
    exportId: flat.exportId,
    ...("wrapFilters" in flat && flat.wrapFilters
      ? { wrapFilters: true as const }
      : {}),
  };
}

export function buildSub(
  swf: SwfFile,
  file: string,
  id: number,
  opts: { spell?: boolean } = {},
): TimelineModel {
  const flat = flattenTimeline(swf, id);
  const analysis = analyzeTimeline(swf, flat, {
    parentIsExport: false,
    file,
    ...(opts.spell ? { spell: true } : {}),
  });
  trim(flat, analysis.frames);
  const annotations = annotateTimeline(swf, flat, file);
  return { flat, analysis, annotations };
}

/** Ids de sublíneas de tiempo colocadas en los frames publicados de `flat`. */
export function subIds(flat: FlatTimeline): Set<number> {
  const out = new Set<number>();
  for (const fr of flat.frames) {
    for (const p of fr) if (p.kind === "sub") out.add(p.charId);
  }
  return out;
}

/**
 * Modelo completo de un fichero. `keepFlat = false` libera las pistas aplanadas tras
 * contar (para las pruebas de cobertura); la etapa usa `buildAnim`/`buildSub` por animación.
 */
export function buildFileModel(swf: SwfFile, file: string): FileModel {
  const model: FileModel = {
    anims: new Map(),
    subs: new Map(),
    published: new Set(),
    warnings: [],
    reasons: new Set(),
  };
  const exports = listAnimExports(swf);
  const jobs: { name: string; exp: AnimExport | null }[] = [];
  if (swf.exports.size === 0) {
    jobs.push({ name: ROOT_ANIM, exp: null });
  } else {
    const lower = new Map<string, string>();
    for (const e of exports) {
      const prev = lower.get(e.name.toLowerCase());
      if (prev !== undefined) {
        pushWarnings(model.warnings, [
          {
            code: "caseCollision",
            file,
            detail: `${e.name} y ${prev} solo difieren en mayúsculas`,
          },
        ]);
        continue;
      }
      lower.set(e.name.toLowerCase(), e.name);
      jobs.push({ name: e.name, exp: e });
    }
  }
  const pending: number[] = [];
  for (const j of jobs) {
    const a = buildAnim(swf, file, j.name, j.exp);
    model.anims.set(j.name, a);
    model.published.add(a.flat.timelineId);
    collect(model, a);
    for (const id of subIds(a.flat)) pending.push(id);
  }
  while (pending.length > 0) {
    const id = pending.pop() as number;
    if (model.subs.has(id)) continue;
    const s = buildSub(swf, file, id);
    model.subs.set(id, s);
    model.published.add(id);
    collect(model, s);
    for (const sid of subIds(s.flat)) pending.push(sid);
  }
  for (const r of clipActionReasons(swf)) model.reasons.add(r);
  return model;
}

function collect(model: FileModel, t: TimelineModel): void {
  pushWarnings(model.warnings, t.analysis.warnings);
  pushWarnings(model.warnings, t.annotations.warnings);
  for (const r of t.analysis.specialReasons) model.reasons.add(r);
  for (const r of t.annotations.specialReasons) model.reasons.add(r);
}

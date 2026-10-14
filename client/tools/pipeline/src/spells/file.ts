/**
 * Procesa un SWF de `clips/spells` que no es procedural (línea de tiempo, paramétrico o sin AS) y
 * escribe su carpeta de salida: `meta.json` y los atlas. Lo ejecutan los workers de la etapa
 * `spells` (sprint 09 T2).
 */
import fs from "node:fs";
import path from "node:path";

import type { AtlasInput } from "../atlas/pack";
import { WEBP_SPRITES } from "../atlas/webp";
import { classifySpell } from "../census/classify-spell";
import { writeAtlas } from "../shapes/atlas-build";
import { type PieceTexture, textureFromSvg } from "../sprites/pieces";
import { SPECIAL_REASONS, type SpecialReason } from "../sprites/types";
import { parseSwf } from "../swf/parse";
import { ensureDir } from "../util/fs";
import { stableStringify } from "../util/json";
import { scanAnchors } from "./anchor";
import { bakeSpell } from "./bake";
import { spellsCacheTag } from "./cache";
import { buildProgramPart, type ProgramPart } from "./program-file";
import { validateSpellMeta } from "./schema";
import {
  SPELL_META_FILE,
  SPELL_META_SCHEMA,
  SPELL_PLAY_FPS,
  SPELL_PROGRAM_FILE,
  type SpellCls,
  type SpellMeta,
  type SpellWarning,
} from "./types";

export interface SpellTask {
  /** ruta relativa a RC (`clips/spells/1009.swf`) */
  rel: string;
  abs: string;
  sha1: string;
  /** nombre del fichero sin extensión (nombre de la carpeta de salida) */
  stem: string;
  /** clase del censo; el fichero se vuelve a clasificar y debe coincidir */
  cls: SpellCls;
  outDir: string;
  cacheDir: string;
  bytes: number;
}

export interface ProgramStats {
  bytes: number;
  pieces: number;
  shapes: number;
  morphs: number;
  texts: number;
  /** morph vacíos en todo su recorrido, descartados con un sondeo */
  probedEmpty: number;
  ops: Record<string, number>;
}

export type SpellFileResult =
  | {
      ok: true;
      rel: string;
      stem: string;
      cls: SpellCls;
      symbols: string[];
      anchor: boolean;
      needsProgram: boolean;
      special: boolean;
      randomized: boolean;
      /** ticks grabados entre todos los símbolos */
      ticks: number;
      textures: number;
      atlasBytes: number;
      metaBytes: number;
      /** solo procedurales y needsProgram */
      program?: ProgramStats;
      warnings: SpellWarning[];
      errors: string[];
      seconds: number;
    }
  | { ok: false; rel: string; error: string };

/** Mayor lado de textura que cabe en una página con separación y extrusión. */
const MAX_TEXTURE = 4096 - 2 - 2;

function dirSize(dir: string, re: RegExp): number {
  let n = 0;
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    if (re.test(f)) n += fs.statSync(path.join(dir, f)).size;
  }
  return n;
}

/** `gfx` numérico si el nombre del fichero son solo dígitos; el nombre si no (`transition`). */
export function gfxOf(stem: string): number | string {
  return /^\d+$/.test(stem) ? Number.parseInt(stem, 10) : stem;
}

/** Atlas de las texturas de un efecto (o de un objeto con programa) en `task.outDir`. */
export async function writeSpellAtlas(
  task: Pick<SpellTask, "rel" | "outDir" | "cacheDir">,
  textures: ReadonlyMap<string, PieceTexture>,
  warnings: SpellWarning[],
): Promise<string[]> {
  if (textures.size === 0) return [];
  const inputs: AtlasInput[] = [];
  for (const t of textures.values()) {
    if (t.width > MAX_TEXTURE || t.height > MAX_TEXTURE) {
      // no cabe en una página de 4.096 px: hueco transparente y aviso
      warnings.push({
        code: "oversizedTexture",
        file: task.rel,
        detail: `${t.name} (${t.width}x${t.height} px a escala 2)`,
      });
      inputs.push({
        name: t.name,
        png: await emptyPng(),
        width: 1,
        height: 1,
        anchor: { x: 0, y: 0 },
      });
      continue;
    }
    inputs.push({
      name: t.name,
      png: t.png,
      width: t.width,
      height: t.height,
      anchor: t.empty
        ? { x: 0, y: 0 }
        : { x: (2 * t.origin[0]) / t.width, y: (2 * t.origin[1]) / t.height },
    });
  }
  const r = await writeAtlas({
    outDir: task.outDir,
    baseName: "atlas",
    inputs,
    webp: WEBP_SPRITES,
    cacheDir: path.join(task.cacheDir, "spells-atlas"),
    tag: spellsCacheTag(),
  });
  return r.sheets;
}

async function emptyPng(): Promise<Buffer> {
  return (await textureFromSvg(undefined)).png;
}

/**
 * SWF de `clips/spells` que son sprites de personaje (animaciones `staticR`, `walkR`...) y no
 * efectos: ningún hechizo los usa (`spells.sprite` de Demonis) y el sprite bueno está en
 * `clips/sprites/<id>.swf` (sprint 08). Se hornea su raíz como cualquier efecto y no llevan programa
 * (decisión provisional del orquestador, sprint 09 T5).
 */
export const ORPHAN_SPRITES: ReadonlySet<string> = new Set(["1056", "1481"]);

export async function processSpellFile(
  task: SpellTask,
): Promise<SpellFileResult> {
  const t0 = Date.now();
  try {
    const swf = parseSwf(fs.readFileSync(task.abs));
    const cl = classifySpell(swf);
    if (cl.cls !== task.cls) {
      return {
        ok: false,
        rel: task.rel,
        error: `el censo dice ${task.cls} y la clasificación ${cl.cls}`,
      };
    }
    if (cl.cls === "procedural") return await processProcedural(task, cl, t0);

    // paramétrico: ¿solo mueve un clip a cellFrom/cellTo?
    const scan = cl.cls === "parametric" ? scanAnchors(swf) : { holders: [] };
    const warnings: SpellWarning[] = [];
    let anchor = "anchor" in scan ? scan.anchor : undefined;
    let divertReason = "reason" in scan ? scan.reason : undefined;
    if (cl.cls === "parametric" && anchor === undefined) {
      divertReason ??= "lee parámetros de un modo no reconocido";
    }
    const baked = await bakeSpell({
      swfPath: task.abs,
      sha1: task.sha1,
      rel: task.rel,
      swf,
      cacheDir: task.cacheDir,
      ...(anchor !== undefined ? { anchorHolders: scan.holders } : {}),
    });
    warnings.push(...baked.warnings);
    if (baked.anchorBad !== undefined) {
      // el ancla no se puede expresar: se rehornea sin ancla y se desvía a procedurales
      divertReason = `ancla no expresable (${baked.anchorBad})`;
      anchor = undefined;
    }
    let result = baked;
    if (baked.anchorBad !== undefined) {
      result = await bakeSpell({
        swfPath: task.abs,
        sha1: task.sha1,
        rel: task.rel,
        swf,
        cacheDir: task.cacheDir,
      });
      warnings.length = 0;
      warnings.push(...result.warnings);
    }
    const diverted = cl.cls === "parametric" && anchor === undefined;
    if (diverted) {
      warnings.push({
        code: "divertedToProcedural",
        file: task.rel,
        detail: `${cl.params.join(", ")}: ${divertReason}`,
      });
    }
    // T5: un horneado con tiradas fijadas o con scripts que no reproduce es solo un escenario por
    // defecto; el efecto lleva además su programa (los sprites huérfanos no son efectos).
    const approximate =
      (result.reasons.size > 0 || result.randomized) &&
      !ORPHAN_SPRITES.has(task.stem);
    if (approximate && !diverted) {
      warnings.push({
        code: "approximateBake",
        file: task.rel,
        detail: [
          ...SPECIAL_REASONS.filter((r) => result.reasons.has(r)),
          ...(result.randomized ? ["random"] : []),
        ].join(", "),
      });
    }
    const needsProgram = diverted || approximate;

    let part: ProgramPart | undefined;
    const textures = new Map(result.textures);
    if (needsProgram) {
      part = await buildProgramPart({ ...task, warnings });
      for (const [k, t] of part.textures) textures.set(k, t);
    }
    const sheets = await writeSpellAtlas(task, textures, warnings);
    const reasons: SpecialReason[] = SPECIAL_REASONS.filter((r) =>
      result.reasons.has(r),
    );
    const meta: SpellMeta = {
      schema: SPELL_META_SCHEMA,
      gfx: gfxOf(task.stem),
      cls: cl.cls,
      sourceSha1: task.sha1,
      swfVersion: swf.version,
      authorFps: swf.fps,
      playFps: SPELL_PLAY_FPS,
      params: cl.params,
      ...(anchor !== undefined ? { anchor } : {}),
      ...(needsProgram ? { needsProgram: true as const } : {}),
      ...(part ? { program: SPELL_PROGRAM_FILE } : {}),
      ...(result.randomized ? { randomized: true as const } : {}),
      special: reasons.length > 0,
      ...(reasons.length > 0 ? { specialReasons: reasons } : {}),
      atlases: sheets,
      symbols: Object.fromEntries(result.symbols),
    };
    const texNames = new Set(result.textures.keys());
    const text = stableStringify(meta);
    const v = validateSpellMeta(JSON.parse(text), texNames);
    if (!v.ok) {
      return {
        ok: false,
        rel: task.rel,
        error: `meta inválido: ${v.errors.slice(0, 6).join("; ")}`,
      };
    }
    ensureDir(task.outDir);
    fs.writeFileSync(path.join(task.outDir, SPELL_META_FILE), text);
    if (part) {
      fs.writeFileSync(path.join(task.outDir, SPELL_PROGRAM_FILE), part.text);
    }
    return {
      ok: true,
      rel: task.rel,
      stem: task.stem,
      cls: cl.cls,
      symbols: Object.keys(meta.symbols),
      anchor: anchor !== undefined,
      needsProgram,
      special: meta.special,
      randomized: result.randomized,
      ticks: result.ticks,
      textures: result.textures.size,
      atlasBytes: dirSize(task.outDir, /^atlas-\d+\.(webp|json)$/),
      metaBytes: Buffer.byteLength(text),
      ...(part ? { program: programStats(part) } : {}),
      warnings: dedupe(warnings),
      errors: result.errors,
      seconds: Math.round((Date.now() - t0) / 100) / 10,
    };
  } catch (e) {
    return {
      ok: false,
      rel: task.rel,
      error: e instanceof Error ? (e.stack ?? e.message) : String(e),
    };
  }
}

function programStats(part: ProgramPart): ProgramStats {
  const count = (k: string): number =>
    part.pieces.filter((p) => p.kind === k).length;
  return {
    bytes: Buffer.byteLength(part.text),
    pieces: part.pieces.length,
    shapes: count("shape"),
    morphs: count("morph"),
    texts: part.pieces.length - count("shape") - count("morph"),
    probedEmpty: part.probedEmpty,
    ops: part.ops,
  };
}

/** Procedural: solo programa y piezas (sin frames horneados de sus símbolos). */
async function processProcedural(
  task: SpellTask,
  cl: { cls: SpellCls; params: string[]; pattern?: string },
  t0: number,
): Promise<SpellFileResult> {
  const swf = parseSwf(fs.readFileSync(task.abs));
  const warnings: SpellWarning[] = [];
  const part = await buildProgramPart({ ...task, warnings });
  const sheets = await writeSpellAtlas(task, part.textures, warnings);
  const meta: SpellMeta = {
    schema: SPELL_META_SCHEMA,
    gfx: gfxOf(task.stem),
    cls: "procedural",
    ...(cl.pattern !== undefined ? { pattern: cl.pattern } : {}),
    sourceSha1: task.sha1,
    swfVersion: swf.version,
    authorFps: swf.fps,
    playFps: SPELL_PLAY_FPS,
    params: cl.params,
    special: false,
    atlases: sheets,
    symbols: part.symbols,
    program: SPELL_PROGRAM_FILE,
  };
  const text = stableStringify(meta);
  const v = validateSpellMeta(JSON.parse(text));
  if (!v.ok) {
    return {
      ok: false,
      rel: task.rel,
      error: `meta inválido: ${v.errors.slice(0, 6).join("; ")}`,
    };
  }
  ensureDir(task.outDir);
  fs.writeFileSync(path.join(task.outDir, SPELL_META_FILE), text);
  fs.writeFileSync(path.join(task.outDir, SPELL_PROGRAM_FILE), part.text);
  return {
    ok: true,
    rel: task.rel,
    stem: task.stem,
    cls: "procedural",
    symbols: Object.keys(meta.symbols),
    anchor: false,
    needsProgram: false,
    special: false,
    randomized: false,
    ticks: 0,
    textures: part.textures.size,
    atlasBytes: dirSize(task.outDir, /^atlas-\d+\.(webp|json)$/),
    metaBytes: Buffer.byteLength(text),
    program: programStats(part),
    warnings: dedupe(warnings),
    errors: [],
    seconds: Math.round((Date.now() - t0) / 100) / 10,
  };
}

function dedupe(ws: SpellWarning[]): SpellWarning[] {
  const seen = new Set<string>();
  const out: SpellWarning[] = [];
  for (const w of ws) {
    const k = `${w.code}|${w.symbol ?? ""}|${w.detail}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(w);
  }
  return out;
}

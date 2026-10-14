/**
 * Programas de los objetos de mapa procedurales (sprint 09 T3, pregunta abierta 2 del sprint): el
 * mismo exportador que los hechizos, pero recortado al subárbol de símbolos que alcanza el export
 * del objeto (la librería `o<n>.swf` entera pesaría decenas de MB de IR). Salida:
 * `OUT/tiles/programs/<id>/{meta.json, program.json, atlas-<n>.webp, atlas-<n>.json}`, con las
 * hojas como piezas (`p<id>`, `p<id>r<ratio>`) en su propio atlas; las texturas fijas del objeto
 * (`tiles.json`, frame 1) siguen donde las dejó el sprint 07.
 */
import fs from "node:fs";
import path from "node:path";

import type { PipelinePaths } from "../config";
import { loadCensus, swfAbs } from "../shapes/icon-common";
import { ensureDir } from "../util/fs";
import { sha1File } from "../util/hash";
import { stableStringify } from "../util/json";
import { writeSpellAtlas } from "./file";
import { exportProgram } from "./program";
import {
  missingAttachTargets,
  programOps,
  programPieces,
  reachFromExports,
  trimProgram,
} from "./program-analysis";
import { programCacheTag } from "./program-file";
import { bakeProgramPieces } from "./program-pieces";
import { schemaErrors } from "./spike/schema";
import { SPELL_PROGRAM_FILE, type SpellWarning } from "./types";

export const OBJECT_PROGRAMS_DIR = path.join("tiles", "programs");

export interface ObjectProgramMeta {
  schema: 1;
  /** id del objeto (nombre del export en la librería) */
  id: number;
  /** librería de origen, sin extensión (`o4`) */
  lib: string;
  sourceSha1: string;
  swfVersion: number;
  atlases: string[];
  program: typeof SPELL_PROGRAM_FILE;
  /** frames de la línea de tiempo del export */
  frames: number;
}

export interface ObjectProgramsResult {
  code: number;
  written: number;
  bytes: number;
  errors: string[];
  warnings: SpellWarning[];
}

/** Objetos procedurales del censo: `[librería, id]`. */
export function proceduralObjects(
  paths: PipelinePaths,
): { lib: string; id: string; rel: string }[] {
  const out: { lib: string; id: string; rel: string }[] = [];
  for (const f of loadCensus(paths).files) {
    if (!/^clips\/gfx\/o\d+\.swf$/.test(f.path)) continue;
    for (const [id, s] of Object.entries(f.symbols ?? {})) {
      if (s.cls === "procedural") {
        out.push({ lib: path.basename(f.path, ".swf"), id, rel: f.path });
      }
    }
  }
  return out.sort((a, b) => Number(a.id) - Number(b.id));
}

export async function stageObjectPrograms(
  paths: PipelinePaths,
): Promise<ObjectProgramsResult> {
  const res: ObjectProgramsResult = {
    code: 0,
    written: 0,
    bytes: 0,
    errors: [],
    warnings: [],
  };
  const byLib = new Map<string, { id: string; rel: string }[]>();
  for (const o of proceduralObjects(paths)) {
    byLib.set(o.lib, [...(byLib.get(o.lib) ?? []), o]);
  }
  for (const [lib, objs] of byLib) {
    const abs = swfAbs(paths, objs[0]?.rel ?? "");
    const sha1 = await sha1File(abs);
    // una sola exportación de la librería para todos sus objetos
    const whole = exportProgram(lib, fs.readFileSync(abs)).program;
    for (const o of objs) {
      try {
        const root = whole.exports[o.id];
        if (root === undefined) throw new Error(`sin export ${o.id} en ${lib}`);
        const program = trimProgram(whole, [root], false);
        program.gfx = o.id;
        const errs = schemaErrors(program);
        if (errs.length > 0) throw new Error(errs.slice(0, 3).join("; "));
        for (const name of missingAttachTargets(program)) {
          res.warnings.push({
            code: "unresolvedAttach",
            file: o.rel,
            detail: `${o.id}: attachMovie("${name}") sin export en la librería`,
          });
        }
        const reached = reachFromExports(program);
        const pieces = programPieces(program, reached);
        const baked = await bakeProgramPieces(
          abs,
          sha1,
          pieces,
          paths.cache,
          programCacheTag(),
        );
        const outDir = path.join(paths.out, OBJECT_PROGRAMS_DIR, o.id);
        fs.rmSync(outDir, { recursive: true, force: true });
        ensureDir(outDir);
        const sheets = await writeSpellAtlas(
          { rel: o.rel, outDir, cacheDir: paths.cache },
          baked.textures,
          res.warnings,
        );
        const text = `${JSON.stringify(program)}\n`;
        const meta: ObjectProgramMeta = {
          schema: 1,
          id: Number(o.id),
          lib,
          sourceSha1: sha1,
          swfVersion: program.swfVersion,
          atlases: sheets,
          program: SPELL_PROGRAM_FILE,
          frames: program.sprites[String(root)]?.frames ?? 1,
        };
        fs.writeFileSync(path.join(outDir, SPELL_PROGRAM_FILE), text);
        fs.writeFileSync(path.join(outDir, "meta.json"), stableStringify(meta));
        res.written += 1;
        res.bytes += Buffer.byteLength(text);
        console.log(
          `[objects] ${o.id} (${lib}): ${Object.keys(program.sprites).length} sprites, ${pieces.length} piezas, ${(Buffer.byteLength(text) / 1024).toFixed(1)} KB, ${Object.keys(programOps(program)).length} opcodes`,
        );
      } catch (e) {
        res.errors.push(
          `${o.rel} ${o.id}: ${e instanceof Error ? e.message : e}`,
        );
      }
    }
  }
  if (res.errors.length > 0) res.code = 1;
  console.log(
    `tiles-programs: ${res.written} objetos procedurales con programa, ${res.errors.length} errores`,
  );
  return res;
}

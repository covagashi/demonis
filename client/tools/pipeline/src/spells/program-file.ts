/**
 * Programa de un efecto (sprint 09 T3): exporta el SWF a `EffectProgram`, lo valida, y hornea las
 * hojas que alcanza como piezas. Lo usa `processSpellFile` para los procedurales y para los
 * paramétricos desviados (`needsProgram`).
 */
import fs from "node:fs";

import { shapesCacheTag } from "../shapes/common";
import type { PieceTexture } from "../sprites/pieces";
import type { EffectProgram } from "./ir";
import { exportProgram } from "./program";
import {
  missingAttachTargets,
  type PieceRef,
  programOps,
  programPieces,
} from "./program-analysis";
import { bakeProgramPieces, programPiecesTag, texName } from "./program-pieces";
import { schemaErrors } from "./spike/schema";
import {
  type ProgramSymbol,
  ROOT_SYMBOL,
  SPELL_EXPORTS,
  type SpellWarning,
} from "./types";

export interface ProgramPart {
  /** contenido de `program.json` */
  text: string;
  program: EffectProgram;
  /** `p<id>` y `p<id>r<ratio>` */
  textures: Map<string, PieceTexture>;
  /** símbolos de programa: la raíz y los exports que pide el cliente */
  symbols: Record<string, ProgramSymbol>;
  pieces: PieceRef[];
  /** morph vacíos en todo su recorrido que no se pidieron ratio a ratio */
  probedEmpty: number;
  ops: Record<string, number>;
}

/** Etiqueta de la caché de piezas de programa. */
export function programCacheTag(): string {
  return programPiecesTag(
    shapesCacheTag(["sprites/pieces.ts", "spells/program-pieces.ts"]),
  );
}

/** Exporta, valida y hornea. Lanza si el programa no cumple el esquema o falta una pieza. */
export async function buildProgramPart(args: {
  rel: string;
  abs: string;
  sha1: string;
  stem: string;
  cacheDir: string;
  warnings: SpellWarning[];
}): Promise<ProgramPart> {
  const { rel, warnings } = args;
  const { program } = exportProgram(args.stem, fs.readFileSync(args.abs));
  const errs = schemaErrors(program);
  if (errs.length > 0) {
    throw new Error(
      `programa fuera de esquema: ${errs.slice(0, 4).join("; ")}`,
    );
  }
  for (const name of missingAttachTargets(program)) {
    warnings.push({
      code: "unresolvedAttach",
      file: rel,
      detail: `attachMovie("${name}") sin export en el SWF`,
    });
  }
  const filtered = [program.root, ...Object.values(program.sprites)].some((s) =>
    s.timeline.some((f) => f.some((op) => "filters" in op && op.filters)),
  );
  if (filtered) {
    warnings.push({
      code: "programFilters",
      file: rel,
      detail: "colocaciones con filtros (SWF 8+); el programa los marca",
    });
  }

  const pieces = programPieces(program);
  const baked = await bakeProgramPieces(
    args.abs,
    args.sha1,
    pieces,
    args.cacheDir,
    programCacheTag(),
  );
  for (const [tex, why] of baked.errors) {
    warnings.push({
      code: "arakneEmpty",
      file: rel,
      detail: `${tex}: ${why.replace(/[A-Za-z]:[\\/][^\s|]*/g, "<ruta>").slice(0, 160)}`,
    });
  }
  if (baked.empty.length > 0) {
    warnings.push({
      code: "emptyPiece",
      file: rel,
      detail: `${baked.empty.length} de ${pieces.length}: ${baked.empty.slice(0, 8).join(", ")}${baked.empty.length > 8 ? ", ..." : ""}`,
    });
  }
  const missing = pieces.filter((p) => !baked.textures.has(texName(p)));
  if (missing.length > 0) {
    throw new Error(
      `piezas sin textura: ${missing.slice(0, 5).map(texName).join(", ")}`,
    );
  }

  const symbols: Record<string, ProgramSymbol> = {
    [ROOT_SYMBOL]: { program: true, frames: program.root.frames },
  };
  for (const name of SPELL_EXPORTS) {
    const id = program.exports[name];
    const sprite = id === undefined ? undefined : program.sprites[String(id)];
    if (sprite) symbols[name] = { program: true, frames: sprite.frames };
  }
  return {
    text: `${JSON.stringify(program)}\n`,
    program,
    textures: baked.textures,
    symbols,
    pieces,
    probedEmpty: baked.probedEmpty.length,
    ops: programOps(program),
  };
}

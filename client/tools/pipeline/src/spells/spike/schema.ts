/** Validación de `EffectProgram` contra `schemas/effect-program.schema.json` (ajv, draft 2020-12). */
import fs from "node:fs";
import path from "node:path";

import Ajv2020 from "ajv/dist/2020.js";

import { PIPELINE_DIR } from "../../config";
import type { EffectProgram } from "./ir";

export const EFFECT_PROGRAM_SCHEMA_PATH = path.join(
  PIPELINE_DIR,
  "schemas",
  "effect-program.schema.json",
);

const validate = new Ajv2020({ allErrors: true, strict: true }).compile(
  JSON.parse(fs.readFileSync(EFFECT_PROGRAM_SCHEMA_PATH, "utf8")),
);

/** Errores de esquema del programa (vacío si es válido). */
export function schemaErrors(program: EffectProgram): string[] {
  if (validate(program)) return [];
  return (validate.errors ?? []).map((e) => `${e.instancePath} ${e.message}`);
}

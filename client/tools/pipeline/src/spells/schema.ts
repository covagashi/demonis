/**
 * Validación de `spells/<gfx>/meta.json` (sprint 09 T2): esquema JSON (ajv, draft 2020-12) e
 * invariantes que el esquema no expresa (longitudes, eventos dentro de rango, alias válidos).
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import Ajv2020, { type ValidateFunction } from "ajv/dist/2020.js";

import { PIPELINE_DIR } from "../config";
import { isAlias, isProgramSymbol, type SpellMeta } from "./types";

export const SPELL_META_SCHEMA_PATH = path.join(
  PIPELINE_DIR,
  "schemas",
  "spell-meta.schema.json",
);

export type SpellValidation =
  | { ok: true; value: SpellMeta }
  | { ok: false; errors: string[] };

let compiled: ValidateFunction | null = null;

function validator(): ValidateFunction {
  if (compiled) return compiled;
  const ajv = new Ajv2020({
    allErrors: true,
    strict: true,
    strictTypes: false,
    allowUnionTypes: true,
  });
  compiled = ajv.compile(
    JSON.parse(readFileSync(SPELL_META_SCHEMA_PATH, "utf8")) as object,
  );
  return compiled;
}

/** Invariantes que el esquema no expresa. `texNames` = texturas del atlas, si se conocen. */
export function spellMetaInvariants(
  meta: SpellMeta,
  texNames?: ReadonlySet<string>,
): string[] {
  const errors: string[] = [];
  if (meta.symbols.root === undefined) {
    errors.push("symbols.root es obligatorio");
  }
  if (meta.anchor !== undefined && !meta.params.includes(meta.anchor)) {
    errors.push(`anchor ${meta.anchor} no está en params`);
  }
  if (
    meta.anchor !== undefined &&
    meta.needsProgram &&
    !meta.special &&
    !meta.randomized
  ) {
    errors.push("anchor con needsProgram solo si el horneado es aproximado");
  }
  if (
    meta.needsProgram &&
    meta.cls === "timeline" &&
    !meta.special &&
    !meta.randomized
  ) {
    errors.push(
      "needsProgram en un timeline solo si el horneado es aproximado",
    );
  }
  if (meta.special !== (meta.specialReasons !== undefined)) {
    errors.push("specialReasons solo y siempre cuando special");
  }
  let anchored = 0;
  const hasProgram = meta.program !== undefined;
  if (
    hasProgram !== (meta.cls === "procedural" || meta.needsProgram === true)
  ) {
    errors.push("program solo y siempre en procedurales y needsProgram");
  }
  for (const [name, s] of Object.entries(meta.symbols)) {
    if (isProgramSymbol(s)) {
      if (meta.cls !== "procedural") {
        errors.push(`symbols.${name}: símbolo de programa en un ${meta.cls}`);
      }
      continue;
    }
    if (meta.cls === "procedural") {
      errors.push(
        `symbols.${name}: un procedural solo lleva símbolos de programa`,
      );
      continue;
    }
    if (isAlias(s)) {
      const t = meta.symbols[s.alias];
      if (!t) errors.push(`symbols.${name}: alias a ${s.alias} inexistente`);
      else if (isAlias(t)) errors.push(`symbols.${name}: alias encadenado`);
      continue;
    }
    if (s.bakedFrames.length !== s.frames) {
      errors.push(
        `symbols.${name}: bakedFrames=${s.bakedFrames.length}, frames=${s.frames}`,
      );
    }
    if (s.loopFrom !== null && s.loopFrom >= s.frames) {
      errors.push(`symbols.${name}: loopFrom >= frames`);
    }
    for (const e of s.events) {
      if (e.f >= s.frames) {
        errors.push(`symbols.${name}: evento ${e.type} en f=${e.f} >= frames`);
      }
    }
    for (let i = 1; i < s.events.length; i++) {
      const cur = s.events[i] as { f: number };
      const prev = s.events[i - 1] as { f: number };
      if (cur.f < prev.f) {
        errors.push(`symbols.${name}: eventos desordenados`);
        break;
      }
    }
    if (texNames) {
      const bad = s.bakedFrames.find((f) => !texNames.has(f.tex));
      if (bad) {
        errors.push(`symbols.${name}: textura ${bad.tex} fuera del atlas`);
      }
    }
    if (s.anchorOffset !== undefined) anchored += 1;
  }
  if ((meta.anchor !== undefined) !== anchored > 0) {
    errors.push(
      "anchorOffset solo y siempre en los símbolos de un efecto con anchor",
    );
  }
  if (meta.cls === "procedural" && meta.pattern === undefined) {
    errors.push("un procedural lleva pattern");
  }
  return errors;
}

/** Valida el contenido publicado (ya parseado). */
export function validateSpellMeta(
  x: unknown,
  texNames?: ReadonlySet<string>,
): SpellValidation {
  const v = validator();
  if (!v(x)) {
    return {
      ok: false,
      errors: (v.errors ?? []).map(
        (e) => `${e.instancePath || "/"} ${e.message ?? e.keyword}`,
      ),
    };
  }
  const meta = x as SpellMeta;
  const errors = spellMetaInvariants(meta, texNames);
  return errors.length ? { ok: false, errors } : { ok: true, value: meta };
}

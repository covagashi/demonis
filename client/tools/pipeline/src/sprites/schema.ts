/**
 * Validación de `meta.json.gz` (sprint 08 T1; schema 2 desde la revisión T8): esquema JSON (ajv,
 * draft 2020-12) sobre el formato publicado, referencias de las tablas y, sobre la vista
 * expandida, las invariantes que el esquema no puede expresar. La usan el test del contrato y la
 * etapa `sprites` (T7) para cada salida.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import Ajv2020, { type ValidateFunction } from "ajv/dist/2020.js";

import { PIPELINE_DIR } from "../config";
import { packedTableErrors, unpackSpriteMeta } from "./packed";
import {
  type AccessoryMeta,
  ANIM_EXPORT_RE,
  type PartDef,
  type PartsTimeline,
  type SpriteMeta,
  type SpriteMetaFile,
  ZONED_PIECE_KEY_RE,
} from "./types";

export const SCHEMAS_DIR = path.join(PIPELINE_DIR, "schemas");
export const SPRITE_META_SCHEMA_PATH = path.join(
  SCHEMAS_DIR,
  "sprite-meta.schema.json",
);
export const ACCESSORY_META_SCHEMA_PATH = path.join(
  SCHEMAS_DIR,
  "accessory-meta.schema.json",
);

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: string[] };

let compiled: { sprite: ValidateFunction; accessory: ValidateFunction } | null =
  null;

function validators(): {
  sprite: ValidateFunction;
  accessory: ValidateFunction;
} {
  if (compiled) return compiled;
  const ajv = new Ajv2020({
    allErrors: true,
    strict: true,
    strictTypes: false,
    allowUnionTypes: true,
  });
  const load = (p: string): object =>
    JSON.parse(readFileSync(p, "utf8")) as object;
  compiled = {
    sprite: ajv.compile(load(SPRITE_META_SCHEMA_PATH)),
    accessory: ajv.compile(load(ACCESSORY_META_SCHEMA_PATH)),
  };
  return compiled;
}

function schemaErrors(fn: ValidateFunction): string[] {
  return (fn.errors ?? []).map(
    (e) => `${e.instancePath || "/"} ${e.message ?? e.keyword}`,
  );
}

function isHole(
  p: PartDef | undefined,
): p is Extract<PartDef, { side: string }> {
  return p !== undefined && "accessorySlot" in p;
}
function isAnchor(p: PartDef | undefined): boolean {
  return p !== undefined && ("chevauchor" in p || "carried" in p);
}

function checkTimeline(
  where: string,
  tl: PartsTimeline,
  meta: Extract<SpriteMeta, { mode: "parts" }>,
  used: { parts: Set<string>; subs: Set<string> },
  errors: string[],
): void {
  if (tl.track.length !== tl.frames) {
    errors.push(
      `${where}: track tiene ${tl.track.length} frames, frames=${tl.frames}`,
    );
  }
  for (const [label, f] of Object.entries(tl.loops)) {
    if (f >= tl.frames) errors.push(`${where}: loops.${label}=${f} >= frames`);
  }
  for (const ev of tl.events) {
    if (ev.f >= tl.frames)
      errors.push(`${where}: evento ${ev.type} en f=${ev.f} >= frames`);
    if (ev.type === "goto") {
      const last = ev.frame + (ev.span ?? 1) - 1;
      if (last >= tl.frames) errors.push(`${where}: goto a ${last} >= frames`);
    }
  }
  tl.track.forEach((frame, f) => {
    for (const pl of frame) {
      const at = `${where}.track[${f}] d=${pl.d}`;
      if ("part" in pl) {
        used.parts.add(pl.part);
        const def = meta.parts[pl.part];
        if (!def) {
          errors.push(`${at}: part ${pl.part} no existe en parts`);
          continue;
        }
        const wantsMf = isHole(def) && def.fix === true;
        if (wantsMf !== (pl.mf !== undefined)) {
          errors.push(`${at}: mf solo y siempre en huecos con fix`);
        }
        if (isAnchor(def) !== (pl.ml !== undefined)) {
          errors.push(`${at}: ml solo y siempre en anclajes`);
        }
      } else {
        used.subs.add(pl.sub);
        if (!meta.subs[pl.sub])
          errors.push(`${at}: sub ${pl.sub} no existe en subs`);
      }
    }
  });
}

/** Invariantes de README §4-9 que el esquema no expresa. */
export function spriteMetaInvariants(meta: SpriteMeta): string[] {
  const errors: string[] = [];
  const animNames = new Set(
    Object.keys(meta.anims).map((n) => n.toLowerCase()),
  );
  if (animNames.size !== Object.keys(meta.anims).length) {
    errors.push("anims: dos claves solo difieren en mayúsculas");
  }
  for (const [key, letters] of Object.entries(meta.dirs)) {
    const layer = key.endsWith("_Front")
      ? "_Front"
      : key.endsWith("_Back")
        ? "_Back"
        : "";
    const stem = key.slice(0, key.length - layer.length);
    for (const l of letters) {
      const name = `${stem}${l}${layer}`;
      if (!ANIM_EXPORT_RE.test(name) || !animNames.has(name.toLowerCase())) {
        errors.push(`dirs.${key}: falta la animación ${name}`);
      }
    }
  }

  if (meta.mode === "baked") {
    for (const [name, a] of Object.entries(meta.anims)) {
      if (a.bakedFrames.length !== a.frames) {
        errors.push(
          `anims.${name}: bakedFrames=${a.bakedFrames.length}, frames=${a.frames}`,
        );
      }
      if (a.loopFrom !== null && a.loopFrom >= a.frames) {
        errors.push(`anims.${name}: loopFrom >= frames`);
      }
      for (const ev of a.events) {
        if (ev.f >= a.frames)
          errors.push(`anims.${name}: evento en f=${ev.f} >= frames`);
      }
    }
    return errors;
  }

  for (const [key, def] of Object.entries(meta.parts)) {
    if (!("tex" in def)) continue;
    const base = key.replace(/z[123]m?$/, "");
    if (def.tex !== `p${base}`)
      errors.push(`parts.${key}: tex debe ser p${base}`);
    const z = ZONED_PIECE_KEY_RE.exec(key);
    if (z && "zone" in def) {
      if (def.mask !== `${def.tex}m`)
        errors.push(`parts.${key}: mask debe ser ${def.tex}m`);
      if (String(def.zone) !== z[2])
        errors.push(`parts.${key}: zone no coincide con la clave`);
      if ((def.zoneSource === "mount") !== (z[3] === "m")) {
        errors.push(`parts.${key}: zoneSource no coincide con la clave`);
      }
    }
  }
  const used = { parts: new Set<string>(), subs: new Set<string>() };
  for (const [name, a] of Object.entries(meta.anims)) {
    checkTimeline(`anims.${name}`, a, meta, used, errors);
  }
  for (const [id, s] of Object.entries(meta.subs)) {
    checkTimeline(`subs.${id}`, s, meta, used, errors);
  }
  for (const k of Object.keys(meta.parts)) {
    if (!used.parts.has(k))
      errors.push(`parts.${k}: no se usa en ninguna pista`);
  }
  for (const k of Object.keys(meta.subs)) {
    if (!used.subs.has(k)) errors.push(`subs.${k}: no se usa en ninguna pista`);
  }
  return errors;
}

/**
 * Valida el contenido publicado (ya descomprimido y parseado) y devuelve la vista expandida.
 */
export function validateSpriteMeta(x: unknown): ValidationResult<SpriteMeta> {
  const v = validators().sprite;
  if (!v(x)) return { ok: false, errors: schemaErrors(v) };
  const file = x as SpriteMetaFile;
  if (file.mode === "parts") {
    const tableErrors = packedTableErrors(file);
    if (tableErrors.length) return { ok: false, errors: tableErrors };
  }
  const meta = unpackSpriteMeta(file);
  const errors = spriteMetaInvariants(meta);
  return errors.length ? { ok: false, errors } : { ok: true, value: meta };
}

export function validateAccessoryMeta(
  x: unknown,
): ValidationResult<AccessoryMeta> {
  const v = validators().accessory;
  if (!v(x)) return { ok: false, errors: schemaErrors(v) };
  const meta = x as AccessoryMeta;
  if (meta.symbol !== `${meta.type}_${meta.gfx}`) {
    return { ok: false, errors: ["symbol debe ser <type>_<gfx>"] };
  }
  return { ok: true, value: meta };
}

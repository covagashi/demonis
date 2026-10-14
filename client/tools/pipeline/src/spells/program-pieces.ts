/**
 * Piezas de un programa (sprint 09 T3): horneado de las hojas que alcanza un `EffectProgram` como
 * piezas del modo `parts` del sprint 08 (`p<id>`, `p<id>r<ratio>`), con la misma textura que
 * `exportPieceTextures` (`textureFromSvg`, escala 2). Se diferencia en cómo pide los morph: un
 * morph puede aparecer en cientos de ratios (357 en `1207.swf`), así que se piden de 24 en 24 por
 * carácter, y si el morph está vacío al principio, en medio y al final se da por vacío en todos
 * los ratios sin llamar a arakne por cada uno.
 */
import fs from "node:fs";
import path from "node:path";

import { svgHasContent } from "../shapes/common";
import { type PieceTexture, textureFromSvg } from "../sprites/pieces";
import { ensureDir } from "../util/fs";
import { exportSymbols } from "../vector/arakne";
import type { PieceRef } from "./program-analysis";

/** Ratios por invocación de PHP. */
export const MORPH_CHUNK = 24;
/** Ratios de sondeo (principio, mitad y final) para detectar un morph vacío. */
const PROBE_RATIOS = [0, 32768, 65535];

interface CachedMeta {
  w: number;
  h: number;
  ox: number;
  oy: number;
  empty: boolean;
}

export interface ProgramPiecesResult {
  /** `p<piece>` -> textura */
  textures: Map<string, PieceTexture>;
  /** `p<piece>` -> motivo por el que arakne no produjo SVG */
  errors: Map<string, string>;
  /** piezas vacías (arakne produjo un SVG sin nada visible) */
  empty: string[];
  /** morph que se dieron por vacíos tras el sondeo (sin una llamada por ratio) */
  probedEmpty: number[];
}

export const texName = (p: PieceRef): string => `p${p.piece}`;

/** Etiqueta de la caché de piezas de programa: cambia con el código que las rasteriza. */
export function programPiecesTag(rasterTag: string): string {
  return `pp1-${rasterTag}`;
}

export async function bakeProgramPieces(
  swfPath: string,
  swfSha1: string,
  pieces: readonly PieceRef[],
  cacheDir: string,
  tag: string,
): Promise<ProgramPiecesResult> {
  const dir = path.join(cacheDir, "spells-program-pieces", tag, swfSha1);
  const arakneCache = path.join(cacheDir, "arakne");
  const textures = new Map<string, PieceTexture>();
  const errors = new Map<string, string>();
  const empty: string[] = [];
  const probedEmpty: number[] = [];

  const load = (name: string): Omit<PieceTexture, "name"> | undefined => {
    const m = path.join(dir, `${name}.json`);
    const p = path.join(dir, `${name}.png`);
    if (!fs.existsSync(m) || !fs.existsSync(p)) return undefined;
    const meta = JSON.parse(fs.readFileSync(m, "utf8")) as CachedMeta;
    return {
      png: fs.readFileSync(p),
      width: meta.w,
      height: meta.h,
      origin: [meta.ox, meta.oy],
      ...(meta.empty ? { empty: true as const } : {}),
    };
  };
  const save = (name: string, t: Omit<PieceTexture, "name">): void => {
    ensureDir(dir);
    fs.writeFileSync(path.join(dir, `${name}.png`), t.png);
    const meta: CachedMeta = {
      w: t.width,
      h: t.height,
      ox: t.origin[0],
      oy: t.origin[1],
      empty: t.empty === true,
    };
    fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(meta));
  };
  const put = (name: string, t: Omit<PieceTexture, "name">): void => {
    textures.set(name, { name, ...t });
    if (t.empty) empty.push(name);
  };

  const todo: PieceRef[] = [];
  for (const p of pieces) {
    const hit = load(texName(p));
    if (hit) put(texName(p), hit);
    else todo.push(p);
  }

  const bake = async (p: PieceRef, svg: string | undefined): Promise<void> => {
    const t = await textureFromSvg(svg);
    save(texName(p), t);
    put(texName(p), t);
  };

  // formas, textos y botones: un lote por carácter
  const plain = todo.filter((p) => p.ratio === undefined);
  if (plain.length > 0) {
    const errs = new Map<string, string>();
    const m = await exportSymbols(
      swfPath,
      [...new Set(plain.map((p) => String(p.charId)))],
      { by: "character", allowMissing: true, errors: errs },
      arakneCache,
    );
    for (const p of plain) {
      const why = errs.get(String(p.charId));
      if (why !== undefined) errors.set(texName(p), why);
      await bake(p, m.get(String(p.charId))?.[0]);
    }
  }

  // morph: por carácter, ratios de 24 en 24
  const byChar = new Map<number, PieceRef[]>();
  for (const p of todo) {
    if (p.ratio === undefined) continue;
    byChar.set(p.charId, [...(byChar.get(p.charId) ?? []), p]);
  }
  const svgAt = async (
    charId: number,
    ratios: number[],
    errs: Map<string, string>,
  ): Promise<Map<number, string | undefined>> => {
    const out = new Map<number, string | undefined>();
    const frames = ratios.map((r) => r + 1);
    const m = await exportSymbols(
      swfPath,
      [String(charId)],
      { by: "character", frames, allowMissing: true, errors: errs },
      undefined,
    );
    const got = m.get(String(charId)) ?? [];
    if (got.length === ratios.length) {
      ratios.forEach((r, i) => {
        out.set(r, got[i]);
      });
      return out;
    }
    // faltan frames: se piden uno a uno para saber cuáles
    for (const r of ratios) {
      const one = await exportSymbols(
        swfPath,
        [String(charId)],
        { by: "character", frames: [r + 1], allowMissing: true, errors: errs },
        undefined,
      );
      out.set(r, one.get(String(charId))?.[0]);
    }
    return out;
  };
  for (const [charId, list] of [...byChar].sort((a, b) => a[0] - b[0])) {
    const ratios = [...new Set(list.map((p) => p.ratio as number))].sort(
      (a, b) => a - b,
    );
    const errs = new Map<string, string>();
    let all: Map<number, string | undefined>;
    if (ratios.length > PROBE_RATIOS.length) {
      const probe = await svgAt(charId, PROBE_RATIOS, errs);
      const visible = [...probe.values()].some(
        (s) => s !== undefined && svgHasContent(s),
      );
      if (!visible && errs.size === 0) {
        probedEmpty.push(charId);
        all = new Map(ratios.map((r) => [r, undefined]));
      } else all = new Map(probe);
    } else all = new Map();
    const rest = ratios.filter((r) => !all.has(r));
    for (let i = 0; i < rest.length; i += MORPH_CHUNK) {
      const part = await svgAt(charId, rest.slice(i, i + MORPH_CHUNK), errs);
      for (const [r, s] of part) all.set(r, s);
    }
    const why = errs.get(String(charId));
    for (const p of list) {
      if (why !== undefined) errors.set(texName(p), why);
      await bake(p, all.get(p.ratio as number));
    }
  }

  return { textures, errors, empty, probedEmpty };
}

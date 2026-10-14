/**
 * Formato publicado de los sprites (schema 2, revisión T8 del sprint 08): las pistas del modo
 * piezas se empaquetan en tablas compartidas por fichero y el JSON se guarda comprimido con gzip
 * en `meta.json.gz` (README §12).
 *
 * - `mats`: matrices únicas, 6 números por matriz, con `MAT_DECIMALS` decimales.
 * - `cxs`: transformaciones de color únicas.
 * - `places`: colocaciones únicas (`m`, `mf`, `ml` y `cx` son índices en las tablas).
 * - `poses`: frames únicos, como listas de índices en `places` en orden de pintado.
 * - `track[f]` de cada animación y sub: índice en `poses`.
 *
 * El orden de las tablas es el de primera aparición recorriendo `anims` y luego `subs`, cada uno
 * por clave ordenada: el resultado es determinista.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

import { stableStringify } from "../util/json";
import {
  type CxJson,
  MAT_DECIMALS,
  type Matrix6,
  type PackedPartsSpriteMeta,
  type PackedPlacement,
  type PackedTimeline,
  type PartsSpriteMeta,
  type PartsTimeline,
  SPRITE_META_FILE,
  type SpriteMeta,
  type SpriteMetaFile,
  type TrackPlacement,
} from "./types";

function roundTo(v: number, decimals: number): number {
  const f = 10 ** decimals;
  const r = Math.round(v * f) / f;
  return Object.is(r, -0) ? 0 : r;
}

/** Matriz con la precisión publicada. */
export function quantizeMatrix(m: Matrix6): Matrix6 {
  return m.map((v, i) => roundTo(v, MAT_DECIMALS[i] as number)) as Matrix6;
}

class Table<T> {
  readonly items: T[] = [];
  private readonly index = new Map<string, number>();
  add(key: string, item: T): number {
    const hit = this.index.get(key);
    if (hit !== undefined) return hit;
    const k = this.items.length;
    this.items.push(item);
    this.index.set(key, k);
    return k;
  }
}

const sortedEntries = <T>(o: Record<string, T>): [string, T][] =>
  Object.entries(o).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));

/** Expande a empaquetado. Los modos horneados solo cambian de versión. */
export function packSpriteMeta(meta: SpriteMeta): SpriteMetaFile {
  if (meta.mode === "baked") return meta;
  const mats = new Table<Matrix6>();
  const cxs = new Table<CxJson>();
  const places = new Table<PackedPlacement>();
  const poses = new Table<number[]>();
  const mat = (m: Matrix6): number => {
    const q = quantizeMatrix(m);
    return mats.add(q.join(","), q);
  };
  const cx = (c: CxJson): number => cxs.add(stableStringify(c), c);
  const place = (pl: TrackPlacement): number => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(pl)) {
      if (v === undefined) continue;
      if (k === "m" || k === "mf" || k === "ml") out[k] = mat(v as Matrix6);
      else if (k === "cx") out[k] = cx(v as CxJson);
      else out[k] = v;
    }
    return places.add(stableStringify(out), out as unknown as PackedPlacement);
  };
  const pack = <T extends PartsTimeline>(
    tl: T,
  ): Omit<T, "track"> & PackedTimeline => {
    const track = tl.track.map((fr) => {
      const ids = fr.map(place);
      return poses.add(ids.join(","), ids);
    });
    return { ...tl, track };
  };
  const anims: PackedPartsSpriteMeta["anims"] = {};
  for (const [k, a] of sortedEntries(meta.anims)) anims[k] = pack(a);
  const subs: PackedPartsSpriteMeta["subs"] = {};
  for (const [k, s] of sortedEntries(meta.subs)) subs[k] = pack(s);
  return {
    ...meta,
    anims,
    subs,
    mats: mats.items.flat(),
    cxs: cxs.items,
    places: places.items,
    poses: poses.items,
  };
}

/** Errores de referencias de las tablas (índices fuera de rango); vacío si todo cuadra. */
export function packedTableErrors(file: PackedPartsSpriteMeta): string[] {
  const errors: string[] = [];
  if (file.mats.length % 6 !== 0)
    errors.push(`mats: ${file.mats.length} números, no es múltiplo de 6`);
  const nm = Math.floor(file.mats.length / 6);
  file.places.forEach((p, k) => {
    for (const key of ["m", "mf", "ml"] as const) {
      const v = (p as unknown as Record<string, number | undefined>)[key];
      if (v !== undefined && v >= nm)
        errors.push(`places[${k}].${key}=${v} fuera de mats (${nm})`);
    }
    if (p.cx !== undefined && p.cx >= file.cxs.length)
      errors.push(`places[${k}].cx=${p.cx} fuera de cxs`);
  });
  file.poses.forEach((pose, k) => {
    for (const i of pose)
      if (i >= file.places.length)
        errors.push(`poses[${k}] cita places[${i}] inexistente`);
  });
  const tls = [
    ...Object.entries(file.anims).map(([n, a]) => [`anims.${n}`, a] as const),
    ...Object.entries(file.subs).map(([n, s]) => [`subs.${n}`, s] as const),
  ];
  for (const [where, tl] of tls) {
    tl.track.forEach((p, f) => {
      if (p >= file.poses.length)
        errors.push(`${where}.track[${f}]=${p} fuera de poses`);
    });
  }
  return errors.slice(0, 50);
}

/** Empaquetado a vista expandida (lo que necesita quien recorre frames). */
export function unpackSpriteMeta(file: SpriteMetaFile): SpriteMeta {
  if (file.mode === "baked") return file;
  const matAt = (k: number): Matrix6 =>
    file.mats.slice(6 * k, 6 * k + 6) as Matrix6;
  const places: TrackPlacement[] = file.places.map((p) => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(p)) {
      if (k === "m" || k === "mf" || k === "ml") out[k] = matAt(v as number);
      else if (k === "cx") out[k] = file.cxs[v as number];
      else out[k] = v;
    }
    return out as unknown as TrackPlacement;
  });
  const poses = file.poses.map((ids) =>
    ids.map((i) => places[i] as TrackPlacement),
  );
  const unpack = <T extends PackedTimeline>(
    tl: T,
  ): Omit<T, "track"> & PartsTimeline => ({
    ...tl,
    track: tl.track.map((p) => poses[p] ?? []),
  });
  const {
    mats: _m,
    cxs: _c,
    places: _p,
    poses: _q,
    anims: a,
    subs: s,
    ...rest
  } = file;
  const anims: PartsSpriteMeta["anims"] = {};
  for (const [k, v] of Object.entries(a)) anims[k] = unpack(v);
  const subs: PartsSpriteMeta["subs"] = {};
  for (const [k, v] of Object.entries(s)) subs[k] = unpack(v);
  return { ...rest, anims, subs };
}

/**
 * gzip determinista: nivel 9 y cabecera sin fecha con el byte de sistema a 255 ("desconocido"),
 * para que dos máquinas den el mismo fichero (A §9.8).
 */
export function gzipDeterministic(data: Buffer | string): Buffer {
  const gz = zlib.gzipSync(data, { level: 9 });
  gz.writeUInt32LE(0, 4);
  gz[9] = 255;
  return gz;
}

/** Codifica el meta publicado (`meta.json.gz`). */
export function encodeSpriteMetaFile(file: SpriteMetaFile): {
  gz: Buffer;
  jsonBytes: number;
} {
  const json = stableStringify(file);
  return { gz: gzipDeterministic(json), jsonBytes: Buffer.byteLength(json) };
}

/** Lee `meta.json.gz` de una carpeta de salida (sin validar). */
export function readSpriteMetaFile(dir: string): SpriteMetaFile {
  const raw = fs.readFileSync(path.join(dir, SPRITE_META_FILE));
  return JSON.parse(zlib.gunzipSync(raw).toString("utf8")) as SpriteMetaFile;
}

/** Lee y expande `meta.json.gz` de una carpeta de salida. */
export function readSpriteMeta(dir: string): SpriteMeta {
  return unpackSpriteMeta(readSpriteMetaFile(dir));
}

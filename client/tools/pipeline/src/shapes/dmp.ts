import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { inflateRawSync } from "node:zlib";

/**
 * Lector de los bancos de recursos modernos de Demonis (`clips/gfx/modern-packs/<id>.dmp`, sprint 29
 * T13). Reproduce las comprobaciones de `Demonis/03-retro/resources/app/modern-resource-store.cjs`
 * (`openStore`, `bank`, `read`, versión 1.8.101), que es quien los sirve al Flash bajo
 * `clips/gfx/modern-native/<id>/...`:
 *
 * - `INDEX.json`: `{ format: "demonis-modern-resource-banks-1", maps: { "<id>": { sha256, bytes, files } } }`.
 * - Banco: `"DMR1"`, longitud de la cabecera (u32 LE, de 2 a 8 MiB), cabecera JSON
 *   `{ format: 1, map: <id>, files: [[nombre, desplazamiento, bytesEmpaquetados, bytes, comprimido, sha256]] }`
 *   y los datos a partir de `8 + longitud`. `comprimido` = 1: deflate sin cabecera (`inflateRaw`).
 *   Nombres: `g/<n>.swf`, `o/<n>.swf`, `ground.swf`, `objects.swf`, `foreground.swf`.
 * - Cada recurso se comprueba con su tamaño y su sha256; el banco entero, con los del índice.
 *
 * No hay cifrado: la única transformación es el deflate.
 */

export const DMP_INDEX_FORMAT = "demonis-modern-resource-banks-1";
const DMP_MAGIC = "DMR1";
const MAX_HEADER = 8 * 1024 * 1024;
const MAX_ENTRY = 64 * 1024 * 1024;
const NAME_RE = /^((g|o)\/[0-9]+\.swf|(ground|objects|foreground)\.swf)$/;
const SHA_RE = /^[a-f0-9]{64}$/;

export interface DmpIndexEntry {
  sha256: string;
  bytes: number;
  files: number;
}

export interface DmpIndex {
  format: string;
  maps: Record<string, DmpIndexEntry>;
}

export interface DmpEntry {
  name: string;
  /** desde el inicio de los datos (`8 + longitud de la cabecera`) */
  offset: number;
  packed: number;
  bytes: number;
  compressed: boolean;
  sha256: string;
}

export interface DmpBank {
  mapId: number;
  buffer: Buffer;
  /** inicio de los datos dentro de `buffer` */
  start: number;
  entries: Map<string, DmpEntry>;
}

const sha256 = (b: Uint8Array): string =>
  createHash("sha256").update(b).digest("hex");

/** Lee y valida `INDEX.json` del directorio de bancos. */
export function readDmpIndex(dir: string): DmpIndex {
  const raw = JSON.parse(
    fs.readFileSync(path.join(dir, "INDEX.json"), "utf8"),
  ) as DmpIndex;
  if (raw.format !== DMP_INDEX_FORMAT || typeof raw.maps !== "object") {
    throw new Error(`INDEX.json: formato no soportado (${String(raw.format)})`);
  }
  return raw;
}

/**
 * Abre un banco ya leído. Con `expected` (la entrada de `INDEX.json`) comprueba además el tamaño,
 * el sha256 y el número de ficheros, como el retrocliente.
 */
export function openDmp(
  buffer: Buffer,
  mapId: number,
  expected?: DmpIndexEntry,
): DmpBank {
  if (expected) {
    if (buffer.length !== expected.bytes || sha256(buffer) !== expected.sha256)
      throw new Error(`banco ${mapId}: no coincide con INDEX.json`);
  }
  if (buffer.length < 8 || buffer.toString("ascii", 0, 4) !== DMP_MAGIC) {
    throw new Error(`banco ${mapId}: sin la firma ${DMP_MAGIC}`);
  }
  const length = buffer.readUInt32LE(4);
  if (length < 2 || length > MAX_HEADER || length + 8 > buffer.length) {
    throw new Error(`banco ${mapId}: cabecera de ${length} bytes rechazada`);
  }
  const header = JSON.parse(buffer.toString("utf8", 8, 8 + length)) as {
    format?: unknown;
    map?: unknown;
    files?: unknown;
  };
  if (
    header.format !== 1 ||
    String(header.map) !== String(mapId) ||
    !Array.isArray(header.files) ||
    (expected !== undefined && header.files.length !== expected.files)
  ) {
    throw new Error(`banco ${mapId}: cabecera con otro esquema`);
  }
  const start = 8 + length;
  const entries = new Map<string, DmpEntry>();
  for (const e of header.files as unknown[]) {
    if (!Array.isArray(e) || e.length !== 6) {
      throw new Error(`banco ${mapId}: entrada mal formada`);
    }
    const [name, offset, packed, bytes, flag, digest] = e as unknown[];
    const ints = [offset, packed, bytes, flag].every(Number.isInteger);
    if (
      typeof name !== "string" ||
      !NAME_RE.test(name) ||
      entries.has(name) ||
      !ints ||
      (offset as number) < 0 ||
      (packed as number) < 0 ||
      (bytes as number) < 0 ||
      (bytes as number) > MAX_ENTRY ||
      (flag !== 0 && flag !== 1) ||
      typeof digest !== "string" ||
      !SHA_RE.test(digest) ||
      start + (offset as number) + (packed as number) > buffer.length
    ) {
      throw new Error(`banco ${mapId}: entrada rechazada ${String(name)}`);
    }
    entries.set(name, {
      name,
      offset: offset as number,
      packed: packed as number,
      bytes: bytes as number,
      compressed: flag === 1,
      sha256: digest,
    });
  }
  return { mapId, buffer, start, entries };
}

/** Bytes de un recurso del banco, descomprimidos y comprobados; `null` si no está. */
export function readDmpEntry(bank: DmpBank, name: string): Buffer | null {
  const e = bank.entries.get(name);
  if (!e) return null;
  const packed = bank.buffer.subarray(
    bank.start + e.offset,
    bank.start + e.offset + e.packed,
  );
  const bytes = e.compressed ? inflateRawSync(packed) : Buffer.from(packed);
  if (bytes.length !== e.bytes || sha256(bytes) !== e.sha256) {
    throw new Error(`banco ${bank.mapId}: ${name} no supera su sha256`);
  }
  return bytes;
}

/** Abre `<dir>/<id>.dmp` comprobándolo con su entrada de `INDEX.json`. */
export function loadDmp(dir: string, index: DmpIndex, mapId: number): DmpBank {
  const expected = index.maps[String(mapId)];
  if (!expected) throw new Error(`banco ${mapId}: no está en INDEX.json`);
  return openDmp(
    fs.readFileSync(path.join(dir, `${mapId}.dmp`)),
    mapId,
    expected,
  );
}

/**
 * Construye un banco en memoria (tests y fixtures): mismas reglas que los de Demonis, con los
 * ficheros en el orden dado y deflate en los que lo pidan.
 */
export function buildDmp(
  mapId: number,
  files: { name: string; data: Buffer; compress?: boolean }[],
  deflate: (b: Buffer) => Buffer,
): Buffer {
  const parts: Buffer[] = [];
  const header: [string, number, number, number, number, string][] = [];
  let offset = 0;
  for (const f of files) {
    const packed = f.compress ? deflate(f.data) : f.data;
    header.push([
      f.name,
      offset,
      packed.length,
      f.data.length,
      f.compress ? 1 : 0,
      sha256(f.data),
    ]);
    parts.push(packed);
    offset += packed.length;
  }
  const json = Buffer.from(
    JSON.stringify({ format: 1, map: mapId, files: header }),
    "utf8",
  );
  const head = Buffer.alloc(8);
  head.write(DMP_MAGIC, 0, "ascii");
  head.writeUInt32LE(json.length, 4);
  return Buffer.concat([head, json, ...parts]);
}

/** Entrada de `INDEX.json` para un banco construido con `buildDmp`. */
export function dmpIndexEntry(bank: Buffer, files: number): DmpIndexEntry {
  return { sha256: sha256(bank), bytes: bank.length, files };
}

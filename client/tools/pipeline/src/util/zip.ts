import { inflateRawSync } from "node:zlib";

export interface ZipEntry {
  name: string;
  data: Buffer;
}

/**
 * Lector ZIP mínimo (métodos 0 y 8) para no añadir dependencias al pipeline.
 * Suficiente para los zip de releases de herramientas (FFDec).
 */
export function unzip(buffer: Buffer): ZipEntry[] {
  const EOCD = 0x06054b50;
  let eocd = -1;
  const from = Math.max(0, buffer.length - 22 - 65536);
  for (let i = buffer.length - 22; i >= from; i--) {
    if (buffer.readUInt32LE(i) === EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("zip: no se encontró el EOCD");
  const count = buffer.readUInt16LE(eocd + 10);
  let pos = buffer.readUInt32LE(eocd + 16);
  const entries: ZipEntry[] = [];
  for (let n = 0; n < count; n++) {
    if (buffer.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error("zip: cabecera central inválida");
    }
    const method = buffer.readUInt16LE(pos + 10);
    const csize = buffer.readUInt32LE(pos + 20);
    const nameLen = buffer.readUInt16LE(pos + 28);
    const extraLen = buffer.readUInt16LE(pos + 30);
    const commentLen = buffer.readUInt32LE(pos + 32) & 0xffff;
    const localOff = buffer.readUInt32LE(pos + 42);
    const name = buffer.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");
    pos += 46 + nameLen + extraLen + commentLen;
    if (buffer.readUInt32LE(localOff) !== 0x04034b50) {
      throw new Error(`zip: cabecera local inválida en ${name}`);
    }
    const lNameLen = buffer.readUInt16LE(localOff + 26);
    const lExtraLen = buffer.readUInt16LE(localOff + 28);
    const start = localOff + 30 + lNameLen + lExtraLen;
    const raw = buffer.subarray(start, start + csize);
    let data: Buffer;
    if (method === 0) data = Buffer.from(raw);
    else if (method === 8) data = inflateRawSync(raw);
    else throw new Error(`zip: método ${method} no soportado (${name})`);
    entries.push({ name, data });
  }
  return entries;
}

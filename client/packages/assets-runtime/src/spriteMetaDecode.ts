/**
 * Lectura de `meta.json.gz` (sprint 57, T3), común al worker y al hilo principal cuando no hay
 * worker: gzip (si lo es), `JSON.parse`, adaptación y empaquetado de las tablas.
 */

import { adaptSpriteMeta } from "./adapters/sprint08";
import { packSpriteMeta, type WireSpriteMeta } from "./placeTables";

export type SpriteMetaReply =
  | { id: number; wire: WireSpriteMeta }
  /** La meta no es válida (la adaptación falló): se recuerda como ausente. */
  | { id: number; invalid: string }
  /** No se pudo leer (gzip o JSON roto): se puede volver a pedir. */
  | { id: number; failed: string };

/** Cabecera de gzip (RFC 1952). */
export function isGzip(bytes: Uint8Array): boolean {
  return bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

export async function gunzipText(bytes: Uint8Array): Promise<string> {
  const stream = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}

/** Texto de un cuerpo que puede venir comprimido o ya descomprimido (`Content-Encoding`). */
export function bodyText(bytes: Uint8Array): Promise<string> {
  return isGzip(bytes)
    ? gunzipText(bytes)
    : Promise.resolve(new TextDecoder().decode(bytes));
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function decodeSpriteMeta(bytes: Uint8Array): Promise<{
  reply: SpriteMetaReply;
  transfer: ArrayBuffer[];
}> {
  let json: unknown;
  try {
    json = JSON.parse(await bodyText(bytes)) as unknown;
  } catch (error) {
    return { reply: { id: 0, failed: errorText(error) }, transfer: [] };
  }
  try {
    const { wire, transfer } = packSpriteMeta(adaptSpriteMeta(json));
    return { reply: { id: 0, wire }, transfer };
  } catch (error) {
    return { reply: { id: 0, invalid: errorText(error) }, transfer: [] };
  }
}

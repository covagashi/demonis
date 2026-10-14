/**
 * Cargador de producción de la biblioteca de sprites: `fetch` para los JSON (404 = `null`),
 * `DecompressionStream("gzip")` para `meta.json.gz`, `Assets.load` y `Spritesheet` de Pixi v8 para
 * las páginas de atlas. No se exporta en `index.ts`.
 */

import {
  Assets,
  Spritesheet,
  type SpritesheetData,
  type Texture,
} from "pixi.js";

import type { SpriteLoader } from "./spriteTypes";

/** `null` con HTTP 404; cualquier otro fallo lanza. */
async function fetchOk(url: string): Promise<Response | null> {
  const response = await fetch(url);
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} al pedir ${url}`);
  }
  return response;
}

/** Cabecera de gzip (RFC 1952). */
function isGzip(bytes: Uint8Array): boolean {
  return bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

async function gunzipText(bytes: Uint8Array): Promise<string> {
  const stream = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}

export function createDefaultSpriteLoader(): SpriteLoader {
  return {
    async json(url) {
      const response = await fetchOk(url);
      return response === null ? null : ((await response.json()) as unknown);
    },
    async gzipJson(url) {
      const response = await fetchOk(url);
      if (response === null) return null;
      const bytes = new Uint8Array(await response.arrayBuffer());
      // Si el protocolo de la app ya sirvió el cuerpo descomprimido (`Content-Encoding`), el
      // `fetch` entrega JSON plano y no hay nada que descomprimir.
      const text = isGzip(bytes)
        ? await gunzipText(bytes)
        : new TextDecoder().decode(bytes);
      return JSON.parse(text) as unknown;
    },
    async atlas(imageUrl, data, options) {
      const image = await Assets.load<Texture>(imageUrl);
      // Antes de la primera subida a la GPU; sin mipmaps queda como lo dejó el cargador (falso).
      image.source.autoGenerateMipmaps = options.mipmaps;
      // meta.scale = "2": Spritesheet fija la resolución de la fuente y las texturas miden en px de Flash.
      const sheet = new Spritesheet(image, data as SpritesheetData);
      return (await sheet.parse()) as Record<string, Texture>;
    },
    release(imageUrl) {
      // `Assets.unload` destruye la textura y su fuente: WebGL borra la textura de la GPU. Las
      // texturas de frame de la página apuntan a esa fuente y la biblioteca ya las olvidó.
      void Assets.unload(imageUrl);
    },
  };
}

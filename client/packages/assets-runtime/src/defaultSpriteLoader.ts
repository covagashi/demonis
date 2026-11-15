/**
 * Cargador de producción de la biblioteca de sprites: `fetch` para los JSON (404 = `null`),
 * `DecompressionStream("gzip")` para `meta.json.gz`, `loadPageTexture` (sprint 58) y `Spritesheet`
 * de Pixi v8 para las páginas de atlas. No se exporta en `index.ts`. Sprint 57, T3: las metas de
 * sprites se leen y adaptan en un worker (`spriteMetaWorker.ts`) compartido por todos los cargadores.
 */

import { Spritesheet, type SpritesheetData, type Texture } from "pixi.js";

import { adaptSpriteMeta } from "./adapters/sprint08";
import { loadPageTexture, releasePageTexture } from "./pageTextures";
import { unpackSpriteMeta } from "./placeTables";
import { bodyText, type SpriteMetaReply } from "./spriteMetaDecode";
import type { SpriteLoader, SpriteMetaResult } from "./spriteTypes";

/** `null` con HTTP 404; cualquier otro fallo lanza. */
async function fetchOk(url: string): Promise<Response | null> {
  const response = await fetch(url);
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} al pedir ${url}`);
  }
  return response;
}

/** En el hilo principal: sin worker o si el worker no arrancó. */
async function decodeHere(bytes: Uint8Array): Promise<SpriteMetaResult> {
  const json = JSON.parse(await bodyText(bytes)) as unknown;
  try {
    return { meta: adaptSpriteMeta(json) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

interface Pending {
  bytes: Uint8Array;
  resolve(result: SpriteMetaResult): void;
  reject(error: Error): void;
}

type Decode = (bytes: Uint8Array) => Promise<SpriteMetaResult>;

/** `undefined` hasta el primer uso; `decodeHere` si no hay worker. */
let decode: Decode | undefined;

function metaDecoder(): Decode {
  if (decode !== undefined) return decode;
  decode = decodeHere;
  if (typeof Worker === "undefined") return decode;
  let worker: Worker;
  try {
    worker = new Worker(new URL("./spriteMetaWorker.ts", import.meta.url), {
      type: "module",
    });
  } catch {
    return decode;
  }
  let next = 1;
  const pending = new Map<number, Pending>();
  worker.onmessage = (event: MessageEvent<SpriteMetaReply>) => {
    const reply = event.data;
    const task = pending.get(reply.id);
    if (task === undefined) return;
    pending.delete(reply.id);
    if ("wire" in reply) task.resolve({ meta: unpackSpriteMeta(reply.wire) });
    else if ("invalid" in reply) task.resolve({ error: reply.invalid });
    else task.reject(new Error(reply.failed));
  };
  // Si el worker no carga (CSP, red), lo pendiente y lo siguiente se lee en el hilo principal.
  worker.onerror = () => {
    worker.terminate();
    decode = decodeHere;
    for (const task of pending.values()) {
      decodeHere(task.bytes).then(task.resolve, task.reject);
    }
    pending.clear();
  };
  decode = (bytes) =>
    new Promise((resolve, reject) => {
      const id = next++;
      pending.set(id, { bytes, resolve, reject });
      // Sin transferir: la copia (unos cientos de KB) deja los bytes para el plan B de `onerror`.
      worker.postMessage({ id, bytes });
    });
  return decode;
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
      return JSON.parse(await bodyText(bytes)) as unknown;
    },
    async spriteMeta(url) {
      const response = await fetchOk(url);
      if (response === null) return null;
      return metaDecoder()(new Uint8Array(await response.arrayBuffer()));
    },
    async atlas(imageUrl, data, options) {
      const image = await loadPageTexture(imageUrl, {
        mipmaps: options.mipmaps,
      });
      // Antes de la primera subida a la GPU (las páginas de `Assets`; las de bytes ya llegan con
      // el ajuste y quizá subidas, sprint 59); sin mipmaps queda como lo dejó el cargador (falso).
      image.source.autoGenerateMipmaps = options.mipmaps;
      // meta.scale = "2": Spritesheet fija la resolución de la fuente y las texturas miden en px de Flash.
      const sheet = new Spritesheet(image, data as SpritesheetData);
      return (await sheet.parse()) as Record<string, Texture>;
    },
    release(imageUrl) {
      // Destruye la textura y su fuente: WebGL borra la textura de la GPU. Las texturas de frame
      // de la página apuntan a esa fuente y la biblioteca ya las olvidó.
      releasePageTexture(imageUrl);
    },
  };
}

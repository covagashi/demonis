/**
 * Texturas de las páginas de atlas (sprint 58). Pixi cargaba cada página como `ImageBitmap` y la
 * premultiplicaba al subirla a la GPU: Chromium lee entonces los píxeles de vuelta y la subida bloquea
 * el hilo principal (12 ms una página de 2052×2096, 48 una de 4064×4052, sin freno). Aquí un worker
 * decodifica y premultiplica, y la página llega como bytes (`BufferImageSource`) que se suben sin
 * conversión: 2,4 y 7 ms. La memoria es la misma (antes el `ImageBitmap`, ahora el buffer), y Pixi
 * conserva el recurso para volver a subirlo si se pierde el contexto.
 *
 * El lienzo 2D de Pixi trata los bytes como no premultiplicados, así que con ese renderizador
 * (`attachPageRenderer`) y sin `Worker` u `OffscreenCanvas` se sigue con `Assets.load`.
 */

import {
  Assets,
  BufferImageSource,
  ExtensionType,
  extensions,
  gpuUploadBufferImageResource,
  Texture,
  type TextureSource,
} from "pixi.js";

import type { PageReply } from "./pageTextureWorker";

const PAGE_UPLOAD = "pippop-page";

/**
 * Página de bytes. Su propio `uploadMethodId`: el subidor de `BufferImageSource` de Pixi para WebGL
 * usa `source.width`, que es lógico, y con la resolución 2 que fija `Spritesheet` subía media fila
 * por fila (páginas a rayas). El de WebGPU ya usa `pixelWidth`.
 */
class PageSource extends BufferImageSource {
  override uploadMethodId = PAGE_UPLOAD;
}

interface GlLike {
  texImage2D(...args: unknown[]): void;
}
interface GlTextureLike {
  target: number;
  internalFormat: number;
  format: number;
  type: number;
  width: number;
  height: number;
}
extensions.add(
  {
    extension: { type: ExtensionType.TextureUploaderWebGL, name: PAGE_UPLOAD },
    id: PAGE_UPLOAD,
    upload(source: PageSource, glTexture: GlTextureLike, gl: GlLike) {
      gl.texImage2D(
        glTexture.target,
        0,
        glTexture.internalFormat,
        source.pixelWidth,
        source.pixelHeight,
        0,
        glTexture.format,
        glTexture.type,
        source.resource,
      );
      glTexture.width = source.pixelWidth;
      glTexture.height = source.pixelHeight;
    },
  } as never,
  {
    ...gpuUploadBufferImageResource,
    extension: { type: ExtensionType.TextureUploaderWebGPU, name: PAGE_UPLOAD },
  },
);

interface Pending {
  resolve(page: { width: number; height: number; data: Uint8Array }): void;
  reject(error: Error): void;
}

interface Pool {
  decode(
    blob: Blob,
  ): Promise<{ width: number; height: number; data: Uint8Array }>;
}

/** Workers del grupo: la entrada al mundo pide unas diez páginas a la vez. */
const POOL_SIZE = 3;
/**
 * Sprint 61: sin trabajo durante este tiempo, el grupo se cierra y se vuelve a crear con la página
 * siguiente. Abiertos, los tres workers retenían de 50 a 120 MB del proceso de la página (sus
 * isolates y lo que dejan los picos de decodificación).
 */
const POOL_IDLE_MS = 3000;

let bitmaps = false;
/** `undefined` sin probar; `null` si no hay worker posible. */
let pool: Pool | null | undefined;
/** Páginas pedidas por la vía de bytes; `viaAssets` si acabaron en `Assets` por un fallo. */
const owned = new Map<string, { task: Promise<Texture>; viaAssets: boolean }>();

/** Lo que se usa del renderizador de Pixi. */
interface PageRenderer {
  readonly name: string;
  readonly texture: { initSource(source: TextureSource): void };
}

/** Renderizadores registrados; `true` si se les sube cada página al llegar. */
const renderers = new Map<PageRenderer, boolean>();

function updateMode(): void {
  bitmaps = [...renderers.keys()].some((r) => r.name === "canvas");
}

/**
 * Registra un renderizador de Pixi (la vista del mundo y la vista previa de personaje, al crear su
 * aplicación); devuelve la baja. Con un lienzo 2D registrado (`name === "canvas"`) las páginas se
 * cargan como `ImageBitmap`. Sprint 59: en los demás, cada página se sube a la GPU en cuanto llega
 * del worker, en su propia tarea, y no todas juntas en el primer fotograma que las dibuja (con la GPU
 * de verdad era la tarea más larga de la entrada al mundo). `upload: false` (la vista previa, que
 * dura poco) no recibe esas subidas.
 */
export function attachPageRenderer(
  renderer: PageRenderer,
  options?: { upload?: boolean },
): () => void {
  renderers.set(renderer, options?.upload ?? true);
  updateMode();
  return () => {
    renderers.delete(renderer);
    updateMode();
  };
}

function uploadNow(source: TextureSource): void {
  for (const [renderer, upload] of renderers) {
    if (!upload || renderer.name === "canvas") continue;
    try {
      renderer.texture.initSource(source);
    } catch {
      // Un renderizador ya destruido: la página se sube al dibujarla, como antes.
    }
  }
}

function createPool(): Pool | null {
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") {
    return null;
  }
  const workers: Worker[] = [];
  try {
    for (let i = 0; i < POOL_SIZE; i++) {
      workers.push(
        new Worker(new URL("./pageTextureWorker.ts", import.meta.url), {
          type: "module",
        }),
      );
    }
  } catch {
    for (const worker of workers) worker.terminate();
    return null;
  }
  let next = 1;
  let turn = 0;
  let closed = false;
  let idle: ReturnType<typeof setTimeout> | undefined;
  const pending = new Map<number, Pending>();
  const close = (): void => {
    closed = true;
    for (const worker of workers) worker.terminate();
    if (pool === self) pool = undefined;
  };
  const failAll = (message: string): void => {
    for (const task of pending.values()) task.reject(new Error(message));
    pending.clear();
  };
  for (const worker of workers) {
    worker.onmessage = (event: MessageEvent<PageReply>) => {
      const reply = event.data;
      const task = pending.get(reply.id);
      if (task === undefined) return;
      pending.delete(reply.id);
      if ("error" in reply) task.reject(new Error(reply.error));
      else {
        task.resolve({
          width: reply.width,
          height: reply.height,
          data: new Uint8Array(reply.buffer),
        });
      }
      if (pending.size === 0) idle = setTimeout(close, POOL_IDLE_MS);
    };
    // Si un worker no carga (CSP, red), se deja el grupo y lo pendiente vuelve a `Assets`.
    worker.onerror = () => {
      clearTimeout(idle);
      closed = true;
      pool = null;
      for (const w of workers) w.terminate();
      failAll("el worker de páginas no arrancó");
    };
  }
  const self: Pool = {
    decode(blob) {
      // Cerrado entre `pagePool()` y aquí (el `fetch` va en medio): a un grupo nuevo.
      if (closed) {
        const fresh = pagePool();
        return fresh === null
          ? Promise.reject(new Error("sin worker de páginas"))
          : fresh.decode(blob);
      }
      clearTimeout(idle);
      return new Promise((resolve, reject) => {
        const id = next++;
        pending.set(id, { resolve, reject });
        const worker = workers[turn++ % workers.length];
        worker?.postMessage({ id, blob });
      });
    },
  };
  return self;
}

function pagePool(): Pool | null {
  if (pool === undefined) pool = createPool();
  return pool;
}

async function loadBytes(
  url: string,
  decoder: Pool,
  mipmaps: boolean,
): Promise<Texture> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} al pedir ${url}`);
  }
  const page = await decoder.decode(await response.blob());
  const source = new PageSource({
    resource: page.data,
    width: page.width,
    height: page.height,
    format: "rgba8unorm",
    alphaMode: "premultiplied-alpha",
    autoGenerateMipmaps: mipmaps,
  });
  uploadNow(source);
  return new Texture({ source, label: url });
}

/**
 * Textura de la página `url`, como `Assets.load` (la misma promesa para la misma URL hasta
 * `releasePageTexture`). Si la vía de bytes falla, la página se carga con `Assets`.
 */
export function loadPageTexture(
  url: string,
  options?: { mipmaps?: boolean },
): Promise<Texture> {
  const have = owned.get(url);
  if (have !== undefined) return have.task;
  const decoder = bitmaps ? null : pagePool();
  if (decoder === null) return Assets.load<Texture>(url);
  const entry = { task: Promise.resolve(Texture.EMPTY), viaAssets: false };
  entry.task = loadBytes(url, decoder, options?.mipmaps ?? false).catch(
    (error: unknown) => {
      // Un 404 o un fallo de red los daría igual `Assets`; un fallo del worker no.
      if (error instanceof Error && error.message.startsWith("HTTP ")) {
        owned.delete(url);
        throw error;
      }
      entry.viaAssets = true;
      return Assets.load<Texture>(url);
    },
  );
  owned.set(url, entry);
  return entry.task;
}

/** Libera la página: destruye la textura y su fuente (WebGL borra la textura de la GPU). */
export function releasePageTexture(url: string): void {
  const entry = owned.get(url);
  if (entry === undefined) {
    void Assets.unload(url);
    return;
  }
  owned.delete(url);
  void entry.task.then(
    (texture) => {
      if (entry.viaAssets) void Assets.unload(url);
      else texture.destroy(true);
    },
    () => undefined,
  );
}

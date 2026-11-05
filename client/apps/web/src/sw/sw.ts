/**
 * Service worker del cliente web (sprint 37, T3). El renderer sigue pidiendo `/assets/<ruta>`; aquí
 * se traduce cada ruta a su objeto por contenido (`/assets/_o/<aa>/<sha1><ext>`) con el índice y
 * sus trozos (`resolve.ts`), y el objeto se guarda en la Cache API: la segunda visita no descarga
 * nada que no haya cambiado. Al publicar una versión nueva se borra lo que ya no nombra.
 *
 * Sin índice (servidor sin `web-publish`, o el primer arranque sin red) la petición pasa tal cual
 * y la sirve el árbol de rutas. Lo construye `vite.config.ts` como `/sw.js`, sin `import`.
 */

import {
  assetRel,
  isWebIndex,
  objectUrl,
  parseRange,
  shardFor,
  shardUrl,
  type WebIndex,
  type WebShard,
} from "./resolve";

// Lo que se usa del ámbito de un service worker (el `lib` del proyecto es DOM, no WebWorker).
interface ExtendableEvent extends Event {
  waitUntil(p: Promise<unknown>): void;
}
interface FetchEvent extends ExtendableEvent {
  readonly request: Request;
  respondWith(r: Promise<Response> | Response): void;
}
interface SwScope {
  readonly location: Location;
  skipWaiting(): Promise<void>;
  readonly clients: { claim(): Promise<void> };
  addEventListener(
    type: "install" | "activate",
    cb: (e: ExtendableEvent) => void,
  ): void;
  addEventListener(type: "fetch", cb: (e: FetchEvent) => void): void;
}

const sw = self as unknown as SwScope;

/** Prefijo de los assets (`?assets=/assets/` al registrar). */
const PREFIX =
  new URLSearchParams(sw.location.search).get("assets") ?? "/assets/";
const OBJECTS = "pippop-objects-v1";
const SHARDS = "pippop-shards-v1";
/** Índice vigente y, por ruta pedida, el objeto que se guardó (para limpiar al cambiar de versión). */
const META = "pippop-meta-v1";
const CURRENT_CACHES = new Set([OBJECTS, SHARDS, META]);
const INDEX_KEY = `${PREFIX}_index.json`;
/**
 * El Caddy manda `Vary: Accept-Encoding` y la Cache API lo respeta al buscar: sin esto, una
 * petición con otras cabeceras no encuentra lo guardado. El objeto es el mismo en cualquier
 * codificación (se guarda ya descomprimido).
 */
const ANY: CacheQueryOptions = { ignoreVary: true };
const metaKey = (rel: string): string =>
  `${PREFIX}_meta/${encodeURIComponent(rel)}`;

let indexPromise: Promise<WebIndex | null> | null = null;
const shardMemo = new Map<string, Promise<WebShard | null>>();

async function storedIndex(): Promise<WebIndex | null> {
  const hit = await (await caches.open(META)).match(INDEX_KEY, ANY);
  if (hit === undefined) return null;
  const value: unknown = await hit.json().catch(() => null);
  return isWebIndex(value) ? value : null;
}

async function shard(hash: string): Promise<WebShard | null> {
  let p = shardMemo.get(hash);
  if (p === undefined) {
    p = (async () => {
      const url = shardUrl(PREFIX, hash);
      const cache = await caches.open(SHARDS);
      let res = await cache.match(url, ANY);
      if (res === undefined) {
        const fresh = await fetch(url);
        if (!fresh.ok) return null;
        await cache.put(url, fresh);
        res = await cache.match(url, ANY);
      }
      return res === undefined ? null : ((await res.json()) as WebShard);
    })().catch(() => null);
    shardMemo.set(hash, p);
    void p.then((v) => {
      if (v === null) shardMemo.delete(hash);
    });
  }
  return p;
}

async function resolveIn(index: WebIndex, rel: string): Promise<string | null> {
  const hash = shardFor(index, rel);
  if (hash === null) return null;
  return (await shard(hash))?.[rel] ?? null;
}

/**
 * Borra lo que la versión nueva ya no usa: por cada ruta guardada, si su objeto cambió se olvida;
 * los objetos que no nombra ninguna ruta vigente y los trozos que no están en el índice, fuera.
 * Solo lee los trozos de las rutas que el jugador ya había pedido.
 */
async function prune(next: WebIndex): Promise<void> {
  const meta = await caches.open(META);
  const keep = new Set<string>();
  const metaPrefix = new URL(`${PREFIX}_meta/`, sw.location.origin).href;
  for (const req of await meta.keys()) {
    if (!req.url.startsWith(metaPrefix)) continue;
    const rel = decodeURIComponent(req.url.slice(metaPrefix.length));
    const stored = await (await meta.match(req))?.text();
    const current = await resolveIn(next, rel);
    if (stored !== undefined && stored === current) keep.add(stored);
    else await meta.delete(req);
  }
  const objects = await caches.open(OBJECTS);
  for (const req of await objects.keys()) {
    const name = req.url.slice(req.url.lastIndexOf("/") + 1);
    if (!keep.has(name)) await objects.delete(req);
  }
  const valid = new Set(Object.values(next.shards).flat());
  const shards = await caches.open(SHARDS);
  for (const req of await shards.keys()) {
    const hash = req.url
      .slice(req.url.lastIndexOf("/") + 1)
      .replace(/\.json$/, "");
    if (!valid.has(hash)) await shards.delete(req);
  }
}

/** Pide el índice sin caché; sin red, el último guardado. Si la versión cambió, limpia. */
async function loadIndex(): Promise<WebIndex | null> {
  const previous = await storedIndex();
  try {
    const res = await fetch(INDEX_KEY, { cache: "no-cache" });
    if (!res.ok) return previous;
    const text = await res.text();
    const value: unknown = JSON.parse(text);
    if (!isWebIndex(value)) return previous;
    if (previous === null || previous.version !== value.version) {
      await (await caches.open(META)).put(
        INDEX_KEY,
        new Response(text, { headers: { "Content-Type": "application/json" } }),
      );
      if (previous !== null) await prune(value);
    }
    return value;
  } catch {
    return previous;
  }
}

function currentIndex(): Promise<WebIndex | null> {
  indexPromise ??= loadIndex();
  return indexPromise;
}

async function rangeOf(res: Response, header: string): Promise<Response> {
  const blob = await res.blob();
  const range = parseRange(header, blob.size);
  if (range === null) {
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${blob.size}` },
    });
  }
  const [start, end] = range;
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      "Content-Type":
        res.headers.get("Content-Type") ?? "application/octet-stream",
      "Content-Range": `bytes ${start}-${end}/${blob.size}`,
      "Content-Length": String(end - start + 1),
      "Accept-Ranges": "bytes",
    },
  });
}

/**
 * Descarga un objeto y lo guarda, una sola vez aunque lo pidan varias rutas a la vez. Se guarda la
 * respuesta entera y se sirve desde la caché: con `clone()` y la red lenta, la rama que no se lee
 * frenaba a la otra y la petición no terminaba (medida de T5).
 */
const inflight = new Map<string, Promise<boolean>>();
function download(objects: Cache, url: string): Promise<boolean> {
  let p = inflight.get(url);
  if (p === undefined) {
    p = (async () => {
      const fresh = await fetch(url);
      if (fresh.status !== 200) return false;
      await objects.put(url, fresh);
      return true;
    })().finally(() => inflight.delete(url));
    inflight.set(url, p);
  }
  return p;
}

async function serveAsset(request: Request, rel: string): Promise<Response> {
  const index = await currentIndex();
  const name = index === null ? null : await resolveIn(index, rel);
  if (name === null) return fetch(request);
  const url = objectUrl(PREFIX, name);
  const objects = await caches.open(OBJECTS);
  let res = await objects.match(url, ANY);
  const meta = await caches.open(META);
  if (res === undefined) {
    if (!(await download(objects, url))) return fetch(url);
    res = await objects.match(url, ANY);
    if (res === undefined) return fetch(url);
    await meta.put(metaKey(rel), new Response(name));
  } else if ((await meta.match(metaKey(rel))) === undefined) {
    await meta.put(metaKey(rel), new Response(name));
  }
  const range = request.headers.get("Range");
  return range === null ? res : rangeOf(res, range);
}

sw.addEventListener("install", (event) => {
  event.waitUntil(sw.skipWaiting());
});

sw.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith("pippop-") && !CURRENT_CACHES.has(name)) {
          await caches.delete(name);
        }
      }
      await sw.clients.claim();
    })(),
  );
});

sw.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== sw.location.origin) return;
  if (request.mode === "navigate") {
    // Cada carga de la página vuelve a mirar el índice (una petición sin caché de pocos KB).
    indexPromise = loadIndex();
    event.waitUntil(indexPromise);
    return;
  }
  const rel = assetRel(url.pathname, PREFIX);
  if (rel === null) return;
  event.respondWith(serveAsset(request, rel).catch(() => fetch(request)));
});

/**
 * Biblioteca de sprites sobre Pixi v8 (sprint 13, T5). Firmas congeladas por T1; tipos y
 * semántica en `spriteTypes.ts` y `packages/world/README.md`, sección «Actores» (15.6). Memoria de
 * vídeo con el patrón de `tiles.ts`: lo pedido con `owner` queda retenido hasta `release(owner)`,
 * lo demás va a una caché LRU por bytes (páginas) y a otra por número (metas).
 */

import type { Texture } from "pixi.js";

import { adaptAccessoryMeta, adaptSpriteMeta } from "./adapters/sprint08";
import { createDefaultSpriteLoader } from "./defaultSpriteLoader";
import type {
  AccessoryMeta,
  Matrix6,
  PartsSpriteMeta,
  SpriteKind,
  SpriteLibrary,
  SpriteLibraryOptions,
  SpriteLoader,
  SpriteMemory,
  SpriteMeta,
  SpriteMetaResult,
} from "./spriteTypes";

/**
 * Caché por defecto de páginas de sprites sin dueño (bytes de vídeo). Un sprite normal ocupa de 1
 * a 4 MiB (una página); 128 MiB guardan los actores de varios mapas recientes. Decisión de T1.
 */
export const DEFAULT_SPRITE_CACHE_BYTES = 128 * 1024 * 1024;

/** Metas sin páginas retenidas que se conservan en memoria (LRU). Decisión de T1. */
export const SPRITE_META_CACHE_COUNT = 64;

/**
 * Mipmaps en las páginas de sprites: no (medido en T6, pregunta 13-12). SSIM contra FFDec del
 * `staticR` de `1058` (el peor caso del 9.2) y `1003` dibujados con `PartsClip` en WebGL: a
 * escala 2 (la de la app a 1.484x864 o más) los mipmaps empeoran (`1058` 0,777 a 0,746; `1003`
 * 0,909 a 0,874); a escala 1 apenas mejoran (0,813 a 0,819; 0,911 a 0,919) y cuestan un tercio más
 * de memoria de vídeo (40 actores: 31 a 41 MiB). Sin mipmaps el runtime iguala la recomposición del
 * pipeline (0,777 frente a 0,776): lo que falta es de la rasterización de las piezas (backlog).
 */
export const DEFAULT_SPRITE_MIPMAPS = false;

const FOLDERS: Readonly<Record<SpriteKind, string>> = {
  sprite: "sprites",
  rider: "riders",
  creature: "creatures",
  aura: "auras",
  object: "tiles/composed",
};

/**
 * Carpeta de un sprite relativa a `baseUrl`, con `/` final: `sprites/10/`, `riders/10/`,
 * `tiles/composed/242/`... El nombre es el `gfxId` en decimal: las carpetas con sufijo
 * (`sprites/2720a/`) no se pueden pedir por id, igual que en el Flash (que carga
 * `<gfxId>.swf`). Hecho en T1.
 */
export function spriteFolder(kind: SpriteKind, gfxId: number): string {
  return `${FOLDERS[kind]}/${gfxId}/`;
}

// ---- Consultas puras sobre una meta ----

/**
 * Clave real de `anims` para un nombre sin distinguir mayúsculas (`meta.animKeys`), o `null`.
 * Una clave exacta gana siempre (hay metas con dos claves que solo difieren en mayúsculas).
 */
export function findAnim(meta: SpriteMeta, name: string): string | null {
  if (Object.hasOwn(meta.anims, name)) return name;
  return meta.animKeys.get(name.toLowerCase()) ?? null;
}

const NO_TEXTURES: ReadonlySet<string> = new Set();
const textureNameCache = new WeakMap<
  SpriteMeta,
  Map<string, ReadonlySet<string>>
>();

function collectPartsTextures(
  meta: PartsSpriteMeta,
  anim: string,
): Set<string> {
  const out = new Set<string>();
  const seenPoses = new Set<number>();
  const seenSubs = new Set<string>();

  const visit = (track: readonly number[]): void => {
    for (const poseIndex of track) {
      if (seenPoses.has(poseIndex)) continue;
      seenPoses.add(poseIndex);
      for (const placeIndex of meta.poses.get(poseIndex) ?? []) {
        const place = meta.places.get(placeIndex);
        if (place === undefined) continue;
        if ("sub" in place) {
          // Las subs se colocan por la misma tabla `poses`; el conjunto evita ciclos.
          if (seenSubs.has(place.sub)) continue;
          seenSubs.add(place.sub);
          const sub = meta.subs[place.sub];
          if (sub !== undefined) visit(sub.track);
          continue;
        }
        const part = meta.parts[place.part];
        if (part === undefined || !("tex" in part)) continue;
        out.add(part.tex);
        if ("mask" in part) out.add(part.mask);
      }
    }
  };

  const timeline = meta.anims[anim];
  if (timeline !== undefined) visit(timeline.track);
  return out;
}

/**
 * Texturas que usa una animación: piezas (`tex` y `mask`) de todas sus poses y, recursivamente,
 * de las subs que coloca; en modo horneado, las `bakedFrames[].tex`. Vacío si no existe.
 * `anim` es una clave de `anims` o un nombre en minúsculas.
 */
export function animTextureNames(
  meta: SpriteMeta,
  anim: string,
): ReadonlySet<string> {
  const key = findAnim(meta, anim);
  if (key === null) return NO_TEXTURES;
  let perMeta = textureNameCache.get(meta);
  if (perMeta === undefined) {
    perMeta = new Map();
    textureNameCache.set(meta, perMeta);
  }
  const cached = perMeta.get(key);
  if (cached !== undefined) return cached;

  let names: Set<string>;
  if (meta.mode === "baked") {
    names = new Set(
      (meta.anims[key]?.bakedFrames ?? []).map((frame) => frame.tex),
    );
  } else {
    names = collectPartsTextures(meta, key);
  }
  perMeta.set(key, names);
  return names;
}

const matrixCache = new WeakMap<Float32Array, Matrix6[]>();

/**
 * Matriz `k` de `mats` (`mats[6k .. 6k+5]`). Cada matriz se construye una vez por meta, así que
 * el dibujo no crea arrays por tick. Lanza `RangeError` si `k` no existe.
 */
export function matrixAt(meta: PartsSpriteMeta, k: number): Matrix6 {
  let cache = matrixCache.get(meta.mats);
  if (cache === undefined) {
    cache = [];
    matrixCache.set(meta.mats, cache);
  }
  const hit = cache[k];
  if (hit !== undefined) return hit;
  const at = 6 * k;
  if (!Number.isInteger(k) || k < 0 || at + 6 > meta.mats.length) {
    throw new RangeError(`matrixAt: la matriz ${k} no existe`);
  }
  const m = meta.mats;
  const matrix: Matrix6 = [
    m[at] ?? 0,
    m[at + 1] ?? 0,
    m[at + 2] ?? 0,
    m[at + 3] ?? 0,
    m[at + 4] ?? 0,
    m[at + 5] ?? 0,
  ];
  cache[k] = matrix;
  return matrix;
}

// ---- Biblioteca ----

interface AtlasPageData {
  frames: Record<string, unknown>;
  meta: { image: string; size?: { w: number; h: number } };
}

/** Una página de atlas: ocupa memoria de vídeo mientras tiene `textures`. */
interface Page {
  jsonUrl: string;
  imageUrl: string;
  /** Bytes RGBA en la GPU una vez subida (más 1/3 con mipmaps). */
  bytes: number;
  /** Dueños que la retienen. */
  owners: Set<object>;
  /** Reloj lógico del último uso: se descarga primero lo más antiguo. */
  lastUse: number;
  /** Datos del `.json`; se sueltan al parsear la imagen y se releen tras una descarga. */
  data: unknown;
  textures?: Record<string, Texture> | undefined;
  loading?: Promise<void> | undefined;
}

/** Una meta de sprite o de accesorio con sus páginas. */
interface Entry {
  key: string;
  meta: SpriteMeta | AccessoryMeta;
  pages: Page[];
  /** Nombre de textura -> página que la contiene. */
  pageOf: Map<string, Page>;
  lastUse: number;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function directoryOf(url: string): string {
  return url.slice(0, url.lastIndexOf("/") + 1);
}

/** `baseUrl` termina en `/` (`"/assets/"`). */
export function createSpriteLibrary(
  baseUrl: string,
  options?: SpriteLibraryOptions,
): SpriteLibrary {
  const loader: SpriteLoader = options?.loader ?? createDefaultSpriteLoader();
  let cacheBudget = options?.cacheBudgetBytes ?? DEFAULT_SPRITE_CACHE_BYTES;
  const mipmaps = options?.mipmaps ?? DEFAULT_SPRITE_MIPMAPS;
  const warn = options?.warn ?? ((message: string) => console.warn(message));
  const warned = new Set<string>();
  const warnOnce = (key: string, message: string): void => {
    if (warned.has(key)) return;
    warned.add(key);
    warn(message);
  };

  const entries = new Map<string, Entry>();
  const loadingEntries = new Map<string, Promise<Entry | null>>();
  /** Claves cuyo 404 (o meta inservible) se recuerda toda la sesión. */
  const missing = new Set<string>();
  /** Lo que tiene textura subida. */
  const resident = new Set<Page>();
  const owned = new Map<object, Set<Page>>();
  /** `release(owner)` cuenta: una carga en curso de ese dueño ya no retiene al terminar. */
  const epochs = new WeakMap<object, number>();
  let clock = 0;

  const epochOf = (owner: object): number => epochs.get(owner) ?? 0;
  const spriteKey = (kind: SpriteKind, gfxId: number): string =>
    `${kind}:${gfxId}`;
  const accessoryKey = (symbol: string): string => `accessory:${symbol}`;

  // ---- Páginas ----

  /** Marca el uso y, con dueño, lo retiene (antes de cargar: nada que se esté pidiendo se descarga). */
  function touch(page: Page, owner: object | undefined): void {
    page.lastUse = ++clock;
    if (owner === undefined) return;
    page.owners.add(owner);
    let set = owned.get(owner);
    if (set === undefined) {
      set = new Set();
      owned.set(owner, set);
    }
    set.add(page);
  }

  function loadPage(page: Page): Promise<void> {
    if (page.loading !== undefined) return page.loading;
    const task: Promise<void> = (async () => {
      // Cede un turno para que `page.loading` ya esté asignada si algo falla enseguida.
      await Promise.resolve();
      try {
        // Tras una descarga los datos ya no están: se releen.
        page.data ??= await loader.json(page.jsonUrl);
        if (page.data === null || page.data === undefined) {
          page.data = undefined;
          throw new Error("la página no existe (404)");
        }
        page.textures = await loader.atlas(page.imageUrl, page.data, {
          mipmaps,
        });
        page.data = undefined;
        resident.add(page);
      } catch (error) {
        warnOnce(
          `page:${page.jsonUrl}`,
          `sprites: no se pudo cargar la página ${page.imageUrl}: ${errorText(error)}`,
        );
        // Un fallo no se recuerda: la siguiente petición lo reintenta.
        page.loading = undefined;
      }
    })();
    page.loading = task;
    return task;
  }

  function unload(page: Page): void {
    resident.delete(page);
    page.loading = undefined;
    page.textures = undefined;
    loader.release?.(page.imageUrl);
  }

  /** Descarga lo más antiguo sin dueño hasta que la caché quepa en el presupuesto. */
  function evict(): void {
    let cached = 0;
    const candidates: Page[] = [];
    for (const page of resident) {
      if (page.owners.size > 0) continue;
      cached += page.bytes;
      candidates.push(page);
    }
    if (cached <= cacheBudget) return;
    candidates.sort((a, b) => a.lastUse - b.lastUse);
    for (const page of candidates) {
      if (cached <= cacheBudget) break;
      cached -= page.bytes;
      unload(page);
    }
  }

  const isRetained = (entry: Entry): boolean =>
    entry.pages.some((page) => page.owners.size > 0);

  /** Olvida las metas más antiguas sin páginas retenidas por encima de `SPRITE_META_CACHE_COUNT`. */
  function evictMetas(): void {
    const free: Entry[] = [];
    for (const entry of entries.values()) {
      if (!isRetained(entry)) free.push(entry);
    }
    let excess = free.length - SPRITE_META_CACHE_COUNT;
    if (excess <= 0) return;
    free.sort((a, b) => a.lastUse - b.lastUse);
    for (const entry of free) {
      if (excess-- <= 0) break;
      for (const page of entry.pages) if (resident.has(page)) unload(page);
      entries.delete(entry.key);
    }
  }

  // ---- Metas ----

  function newPage(folder: string, atlas: string, data: unknown): Page {
    const page = data as AtlasPageData;
    const size = page.meta.size;
    const jsonUrl = folder + atlas;
    const base = size === undefined ? 0 : size.w * size.h * 4;
    return {
      jsonUrl,
      imageUrl: directoryOf(jsonUrl) + page.meta.image,
      bytes: mipmaps ? Math.ceil((base * 4) / 3) : base,
      owners: new Set(),
      lastUse: 0,
      data,
    };
  }

  /**
   * Lee la meta y los `.json` de sus páginas. `null` si no existe o no se adapta (recordado);
   * un fallo de red o de una página avisa una vez, resuelve `null` y no se recuerda.
   */
  function loadEntry(
    key: string,
    folder: string,
    read: () => Promise<unknown | null>,
    adapt: (json: unknown) => SpriteMeta | AccessoryMeta,
  ): Promise<Entry | null> {
    if (missing.has(key)) return Promise.resolve(null);
    const have = entries.get(key);
    if (have !== undefined) {
      have.lastUse = ++clock;
      return Promise.resolve(have);
    }
    const pending = loadingEntries.get(key);
    if (pending !== undefined) return pending;

    const task: Promise<Entry | null> = (async () => {
      try {
        const raw = await read();
        if (raw === null) {
          missing.add(key);
          return null;
        }
        let meta: SpriteMeta | AccessoryMeta;
        try {
          meta = adapt(raw);
        } catch (error) {
          warnOnce(
            `meta:${key}`,
            `sprites: la meta de ${folder} no es válida: ${errorText(error)}`,
          );
          missing.add(key);
          return null;
        }
        const datas = await Promise.all(
          meta.atlases.map((atlas) => loader.json(folder + atlas)),
        );
        const pages: Page[] = [];
        const pageOf = new Map<string, Page>();
        datas.forEach((data, i) => {
          const atlas = meta.atlases[i] ?? "";
          if (data === null) throw new Error(`falta la página ${atlas}`);
          const page = newPage(folder, atlas, data);
          pages.push(page);
          for (const name of Object.keys((data as AtlasPageData).frames)) {
            if (!pageOf.has(name)) pageOf.set(name, page);
          }
        });
        const entry: Entry = { key, meta, pages, pageOf, lastUse: ++clock };
        entries.set(key, entry);
        evictMetas();
        return entry;
      } catch (error) {
        warnOnce(
          `load:${key}`,
          `sprites: no se pudo cargar ${folder}: ${errorText(error)}`,
        );
        return null;
      } finally {
        loadingEntries.delete(key);
      }
    })();
    loadingEntries.set(key, task);
    return task;
  }

  function loadSprite(kind: SpriteKind, gfxId: number): Promise<Entry | null> {
    const folder = baseUrl + spriteFolder(kind, gfxId);
    const url = `${folder}meta.json.gz`;
    const { spriteMeta } = loader;
    if (spriteMeta === undefined) {
      return loadEntry(
        spriteKey(kind, gfxId),
        folder,
        () => loader.gzipJson(url),
        adaptSpriteMeta,
      );
    }
    // Sprint 57, T3: leída y adaptada en el worker; aquí solo se separa la meta inválida.
    return loadEntry(
      spriteKey(kind, gfxId),
      folder,
      () => spriteMeta.call(loader, url),
      (result) => {
        const read = result as SpriteMetaResult;
        if ("error" in read) throw new Error(read.error);
        return read.meta;
      },
    );
  }

  function loadAccessory(symbol: string): Promise<Entry | null> {
    const folder = `${baseUrl}accessories/${symbol}/`;
    return loadEntry(
      accessoryKey(symbol),
      folder,
      () => loader.json(`${folder}meta.json`),
      adaptAccessoryMeta,
    );
  }

  /** Retiene las páginas a nombre de `owner` (si no se soltó entretanto) y las sube. */
  async function retainAndUpload(
    pages: Iterable<Page>,
    owner: object,
    epoch: number,
  ): Promise<void> {
    const list = [...pages];
    if (epochOf(owner) === epoch) {
      for (const page of list) touch(page, owner);
    } else {
      // El dueño se soltó mientras cargaba la meta: no se retiene nada.
      return;
    }
    await Promise.all(list.map(loadPage));
    evict();
    evictMetas();
  }

  // ---- API ----

  async function load(
    kind: SpriteKind,
    gfxId: number,
  ): Promise<SpriteMeta | null> {
    const entry = await loadSprite(kind, gfxId);
    return entry === null ? null : (entry.meta as SpriteMeta);
  }

  function meta(
    kind: SpriteKind,
    gfxId: number,
  ): SpriteMeta | null | undefined {
    const key = spriteKey(kind, gfxId);
    if (missing.has(key)) return null;
    const entry = entries.get(key);
    if (entry === undefined) return undefined;
    entry.lastUse = ++clock;
    return entry.meta as SpriteMeta;
  }

  async function loadAnims(
    kind: SpriteKind,
    gfxId: number,
    anims: readonly string[],
    owner: object,
  ): Promise<void> {
    try {
      const epoch = epochOf(owner);
      const entry = await loadSprite(kind, gfxId);
      if (entry === null) return;
      const spriteMeta = entry.meta as SpriteMeta;
      const pages = new Set<Page>();
      for (const anim of anims) {
        for (const tex of animTextureNames(spriteMeta, anim)) {
          const page = entry.pageOf.get(tex);
          if (page === undefined) {
            warnOnce(
              `tex:${entry.key}:${tex}`,
              `sprites: la textura ${tex} de ${entry.key} no está en ninguna página`,
            );
          } else {
            pages.add(page);
          }
        }
      }
      entry.lastUse = ++clock;
      await retainAndUpload(pages, owner, epoch);
    } catch (error) {
      warnOnce(
        `loadAnims:${kind}:${gfxId}`,
        `sprites: loadAnims ${kind} ${gfxId}: ${errorText(error)}`,
      );
    }
  }

  function texture(
    kind: SpriteKind,
    gfxId: number,
    tex: string,
  ): Texture | undefined {
    const entry = entries.get(spriteKey(kind, gfxId));
    return entry?.pageOf.get(tex)?.textures?.[tex];
  }

  async function accessory(
    symbol: string,
    owner: object,
  ): Promise<AccessoryMeta | null> {
    try {
      const epoch = epochOf(owner);
      const entry = await loadAccessory(symbol);
      if (entry === null) return null;
      entry.lastUse = ++clock;
      await retainAndUpload(entry.pages, owner, epoch);
      return entry.meta as AccessoryMeta;
    } catch (error) {
      warnOnce(
        `accessory:${symbol}`,
        `sprites: accesorio ${symbol}: ${errorText(error)}`,
      );
      return null;
    }
  }

  function accessoryTexture(symbol: string, tex: string): Texture | undefined {
    const entry = entries.get(accessoryKey(symbol));
    return entry?.pageOf.get(tex)?.textures?.[tex];
  }

  function release(owner: object): void {
    epochs.set(owner, epochOf(owner) + 1);
    const pages = owned.get(owner);
    if (pages === undefined) return;
    owned.delete(owner);
    for (const page of pages) page.owners.delete(owner);
    evict();
    evictMetas();
  }

  function memory(): SpriteMemory {
    const out: SpriteMemory = {
      bytes: 0,
      pinnedBytes: 0,
      pages: 0,
      metas: entries.size,
    };
    for (const page of resident) {
      out.bytes += page.bytes;
      if (page.owners.size > 0) out.pinnedBytes += page.bytes;
      out.pages++;
    }
    return out;
  }

  return {
    load,
    meta,
    loadAnims,
    texture,
    accessory,
    accessoryTexture,
    release,
    memory,
    setCacheBudget(bytes) {
      cacheBudget = Number.isFinite(bytes) && bytes >= 0 ? bytes : cacheBudget;
      evict();
      evictMetas();
    },
  };
}

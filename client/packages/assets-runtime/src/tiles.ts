/**
 * Biblioteca de tiles sobre Pixi v8 (sprint 12, T4). Firmas congeladas por T1
 * (`sprints/sprint-12-renderer-mundo.md`, T4, y `packages/world/README.md`, «Biblioteca de
 * tiles» y «Fondos»).
 */

import type { Texture } from "pixi.js";

import { createDefaultTileLoader } from "./defaultTileLoader";
import type {
  BackgroundTexture,
  TileInfo,
  TileKind,
  TileLayer,
  TileLibrary,
  TileLibraryOptions,
  TileLoader,
  TileMemory,
} from "./tileTypes";

/**
 * Caché por defecto de páginas y fondos sin dueño (bytes de vídeo): unas 16 páginas de tiles de
 * 2.048, o las de 3 o 4 mapas recientes. Revisión final del sprint 12, pregunta 23.
 */
export const DEFAULT_TILE_CACHE_BYTES = 256 * 1024 * 1024;

/** Mapas cuyo fondo sale de `frigost_backgrounds` (VERIFICADO-CLIENTE `MapHandler.as:54-149`). */
export const FRIGOST_BACKGROUND_MAP_RANGES: ReadonlyArray<
  readonly [number, number]
> = [
  [21000, 21895],
  [21900, 21920],
  [20694, 20697],
];

/**
 * Claves de `backgrounds/index.json` que se prueban, en orden, para el fondo de un mapa; `[]`
 * si `backgroundId == 0`. Mapa de Frigost: `["<bg>", "ground/<bg>"]`; resto:
 * `["ground/<bg>", "<bg>"]`. Si ninguna existe, la biblioteca prueba el suelo `<bg>` del atlas.
 */
export function backgroundKeys(mapId: number, backgroundId: number): string[] {
  if (backgroundId === 0) return [];
  const bg = String(backgroundId);
  const frigost = FRIGOST_BACKGROUND_MAP_RANGES.some(
    ([from, to]) => mapId >= from && mapId <= to,
  );
  return frigost ? [bg, `ground/${bg}`] : [`ground/${bg}`, bg];
}

// ---- Formatos de `assets-out` (README de `@dc/world`, sección 8) ----

interface RawEntry {
  kind: string;
  origin: [number, number];
  sizePx: [number, number];
  tex?: string[];
  child?: boolean;
  fps?: number;
  isBackground?: boolean;
  file?: string;
}

interface RawTiles {
  atlases: string[];
  ground: Record<string, RawEntry>;
  object: Record<string, RawEntry>;
}

interface RawBackground {
  file: string;
  originPx: [number, number];
  sizePx: [number, number];
  bitmapPx?: [number, number];
}

/** `tiles/composed/index.json` (sprint 13, T9): objetos publicados también en modo piezas. */
interface RawComposedIndex {
  objects?: number[];
}

interface RawAtlasPage {
  frames: Record<string, unknown>;
  meta: { image: string; size?: { w: number; h: number } };
}

/**
 * `tiles/atlas/index.json` (sprint 37, T4; etapa `asset-indexes` del pipeline): de cada página de
 * `atlases`, en el mismo orden, la imagen, su tamaño y los nombres de sus texturas. Con él,
 * `ready()` no lee los 747 `.json` de páginas (4,3 MB) para saber dónde está cada textura: cada
 * página se lee al cargarla.
 */
interface RawAtlasIndex {
  v: 1;
  atlases: string[];
  pages: Array<{ image: string; size: [number, number]; frames: string[] }>;
}

function isAtlasIndex(
  x: unknown,
  atlases: readonly string[],
): x is RawAtlasIndex {
  if (typeof x !== "object" || x === null) return false;
  const i = x as Partial<RawAtlasIndex>;
  return (
    i.v === 1 &&
    Array.isArray(i.atlases) &&
    Array.isArray(i.pages) &&
    i.pages.length === atlases.length &&
    i.atlases.length === atlases.length &&
    i.atlases.every((a, n) => a === atlases[n])
  );
}

const KINDS: ReadonlySet<string> = new Set<TileKind>([
  "static",
  "random_variant",
  "random_child",
  "stop_multi",
  "anim_loop",
  "anim_child",
  "procedural",
]);

const TILE_FPS = 60;

interface Entry {
  info: TileInfo;
  /** Nombres de textura de los atlas, 1-based por posición. */
  tex: readonly string[];
}

/** Algo que ocupa memoria de vídeo y se puede descargar: una página de atlas o una imagen suelta. */
interface Resident {
  /** Bytes RGBA en la GPU una vez subida. */
  bytes: number;
  /** Dueños que la retienen (`load` y `loadBackground` con `owner`). */
  owners: Set<object>;
  /** Reloj lógico del último uso: se descarga primero lo más antiguo. */
  lastUse: number;
  loading?: Promise<void> | undefined;
}

interface Page extends Resident {
  jsonUrl: string;
  imageUrl: string;
  /** Datos del `.json`; se sueltan cuando la imagen ya se parseó (y se releen tras una descarga). */
  data: unknown;
  textures?: Record<string, Texture> | undefined;
}

interface Image extends Resident {
  file: string;
  texture?: Texture | undefined;
}

function toKind(raw: RawEntry): TileKind {
  if (raw.child === true) {
    if (raw.kind === "random_variant") return "random_child";
    if (raw.kind === "anim_loop") return "anim_child";
  }
  return raw.kind as TileKind;
}

function toEntry(raw: RawEntry): Entry | undefined {
  if (!KINDS.has(raw.kind)) return undefined;
  const tex = raw.tex ?? [];
  const kind = toKind(raw);
  const info: TileInfo = {
    kind,
    frames: raw.isBackground === true ? 1 : tex.length,
    originPx: raw.origin,
    sizePx: raw.sizePx,
  };
  if (kind === "random_variant" || kind === "random_child") {
    info.variants = info.frames;
  }
  if (kind === "anim_loop" || kind === "anim_child") {
    info.fps = raw.fps ?? TILE_FPS;
  }
  if (raw.isBackground === true) info.isBackground = true;
  return { info, tex };
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function directoryOf(url: string): string {
  return url.slice(0, url.lastIndexOf("/") + 1);
}

/** `baseUrl` termina en `/` (por ejemplo `window.dc.assetsBaseUrl`, `"dca://assets/"`). */
export function createTileLibrary(
  baseUrl: string,
  options?: TileLibraryOptions,
): TileLibrary {
  const loader: TileLoader = options?.loader ?? createDefaultTileLoader();
  let cacheBudget = options?.cacheBudgetBytes ?? DEFAULT_TILE_CACHE_BYTES;
  const warn = options?.warn ?? ((message: string) => console.warn(message));
  const warned = new Set<string>();
  const warnOnce = (key: string, message: string): void => {
    if (warned.has(key)) return;
    warned.add(key);
    warn(message);
  };

  let isReady = false;
  let readyPromise: Promise<void> | undefined;
  const entries: Record<TileLayer, Map<number, Entry>> = {
    ground: new Map(),
    object: new Map(),
  };
  const pageOfTexture = new Map<string, Page>();
  let backgroundIndex = new Map<string, RawBackground>();

  const images = new Map<string, Image>();
  const backgroundCache = new Map<string, BackgroundTexture>();
  /** Lo que tiene textura subida (páginas e imágenes). */
  const resident = new Set<Page | Image>();
  const owned = new Map<object, Set<Page | Image>>();
  let clock = 0;

  /**
   * Ids de objeto compuestos por piezas (`tiles/composed/index.json`, sprint 13 T10). Un 404 (o
   * cualquier fallo) = ninguno; solo un fallo que no sea 404 avisa.
   */
  async function readComposed(): Promise<ReadonlySet<number>> {
    try {
      const raw = (await loader.json(
        `${baseUrl}tiles/composed/index.json`,
      )) as RawComposedIndex | null;
      return new Set((raw?.objects ?? []).filter((id) => Number.isInteger(id)));
    } catch (error) {
      const text = errorText(error);
      if (!/\b404\b|ENOENT/.test(text)) {
        warnOnce(
          "composed",
          `tiles: no se pudo leer tiles/composed/index.json (se dibujan horneados): ${text}`,
        );
      }
      return new Set();
    }
  }

  function pagesFromIndex(index: RawAtlasIndex): Array<[Page, string[]]> {
    return index.pages.map((raw, n) => {
      const jsonUrl = baseUrl + (index.atlases[n] as string);
      const page: Page = {
        jsonUrl,
        imageUrl: directoryOf(jsonUrl) + raw.image,
        data: undefined,
        bytes: raw.size[0] * raw.size[1] * 4,
        owners: new Set(),
        lastUse: 0,
      };
      return [page, raw.frames];
    });
  }

  /** Sin índice (assets anteriores al sprint 37): se leen todas las páginas. */
  function readAllPages(atlases: string[]): Promise<Array<[Page, string[]]>> {
    return Promise.all(
      atlases.map(async (path): Promise<[Page, string[]]> => {
        const jsonUrl = baseUrl + path;
        const data = (await loader.json(jsonUrl)) as RawAtlasPage;
        const size = data.meta.size;
        const page: Page = {
          jsonUrl,
          imageUrl: directoryOf(jsonUrl) + data.meta.image,
          data,
          bytes: size === undefined ? 0 : size.w * size.h * 4,
          owners: new Set(),
          lastUse: 0,
        };
        return [page, Object.keys(data.frames)];
      }),
    );
  }

  async function readEverything(): Promise<void> {
    const [rawTiles, rawIndex, composed] = await Promise.all([
      loader.json(`${baseUrl}tiles/tiles.json`) as Promise<RawTiles>,
      loader.json(`${baseUrl}backgrounds/index.json`) as Promise<
        Record<string, RawBackground>
      >,
      readComposed(),
    ]);

    const index = await loader
      .json(`${baseUrl}tiles/atlas/index.json`)
      .catch(() => null);
    const pages = isAtlasIndex(index, rawTiles.atlases)
      ? pagesFromIndex(index)
      : await readAllPages(rawTiles.atlases);
    for (const [page, names] of pages) {
      for (const name of names) {
        if (!pageOfTexture.has(name)) pageOfTexture.set(name, page);
      }
    }

    for (const layer of ["ground", "object"] as const) {
      for (const [id, raw] of Object.entries(rawTiles[layer])) {
        const entry = toEntry(raw);
        if (entry === undefined) {
          warnOnce(
            `kind:${layer}:${id}`,
            `tiles: clase desconocida "${raw.kind}" en ${layer} ${id}`,
          );
          continue;
        }
        // Solo objetos: `MapRenderer` los dibuja con un `PartsClip` si tiene `sprites` (T10).
        if (layer === "object" && composed.has(Number(id))) {
          entry.info.composed = true;
        }
        entries[layer].set(Number(id), entry);
      }
    }
    backgroundIndex = new Map(Object.entries(rawIndex));
    isReady = true;
  }

  function ready(): Promise<void> {
    readyPromise ??= readEverything().catch((error: unknown) => {
      // Un fallo de lectura deja reintentar `ready()` desde cero.
      readyPromise = undefined;
      pageOfTexture.clear();
      throw error;
    });
    return readyPromise;
  }

  /** Marca el uso y, con dueño, lo retiene (antes de cargar: nada que se esté pidiendo se descarga). */
  function touch(item: Page | Image, owner: object | undefined): void {
    item.lastUse = ++clock;
    if (owner === undefined) return;
    item.owners.add(owner);
    let set = owned.get(owner);
    if (set === undefined) {
      set = new Set();
      owned.set(owner, set);
    }
    set.add(item);
  }

  function loadPage(page: Page): Promise<void> {
    page.loading ??= (async () => {
      try {
        // Tras una descarga los datos ya no están: se releen.
        page.data ??= await loader.json(page.jsonUrl);
        page.textures = await loader.atlas(page.imageUrl, page.data);
        page.data = undefined;
        resident.add(page);
      } catch (error) {
        warnOnce(
          `page:${page.jsonUrl}`,
          `tiles: no se pudo cargar la página ${page.imageUrl}: ${errorText(error)}`,
        );
      }
    })();
    return page.loading;
  }

  function imageOf(raw: RawBackground): Image {
    let image = images.get(raw.file);
    if (image === undefined) {
      const [w, h] = raw.bitmapPx ?? [0, 0];
      image = {
        file: raw.file,
        bytes: w * h * 4,
        owners: new Set(),
        lastUse: 0,
      };
      images.set(raw.file, image);
    }
    return image;
  }

  function loadImage(image: Image): Promise<void> {
    image.loading ??= (async () => {
      try {
        const texture = await loader.image(baseUrl + image.file);
        image.texture = texture;
        if (image.bytes === 0) {
          const src = texture.source as
            | { pixelWidth?: number; pixelHeight?: number }
            | undefined;
          image.bytes = (src?.pixelWidth ?? 0) * (src?.pixelHeight ?? 0) * 4;
        }
        resident.add(image);
      } catch (error) {
        warnOnce(
          `image:${image.file}`,
          `tiles: no se pudo cargar la imagen ${image.file}: ${errorText(error)}`,
        );
      }
    })();
    return image.loading;
  }

  function unload(item: Page | Image): void {
    resident.delete(item);
    item.loading = undefined;
    backgroundCache.clear();
    if ("imageUrl" in item) {
      item.textures = undefined;
      loader.release?.(item.imageUrl);
    } else {
      item.texture = undefined;
      loader.release?.(baseUrl + item.file);
    }
  }

  /** Descarga lo más antiguo sin dueño hasta que la caché quepa en el presupuesto. */
  function evict(): void {
    let cached = 0;
    const candidates: Array<Page | Image> = [];
    for (const item of resident) {
      if (item.owners.size > 0) continue;
      cached += item.bytes;
      candidates.push(item);
    }
    if (cached <= cacheBudget) return;
    candidates.sort((a, b) => a.lastUse - b.lastUse);
    for (const item of candidates) {
      if (cached <= cacheBudget) break;
      cached -= item.bytes;
      unload(item);
    }
  }

  async function safeReady(): Promise<boolean> {
    try {
      await ready();
      return true;
    } catch (error) {
      warnOnce(
        "ready",
        `tiles: no se pudo leer la biblioteca: ${errorText(error)}`,
      );
      return false;
    }
  }

  function pagesOf(layer: TileLayer, ids: Iterable<number>): Set<Page> {
    const pages = new Set<Page>();
    for (const id of ids) {
      const entry = entries[layer].get(id);
      if (entry === undefined) continue;
      for (const name of entry.tex) {
        const page = pageOfTexture.get(name);
        if (page === undefined) {
          warnOnce(
            `tex:${name}`,
            `tiles: la textura ${name} (${layer} ${id}) no está en ninguna página`,
          );
        } else {
          pages.add(page);
        }
      }
    }
    return pages;
  }

  type BackgroundSource =
    | { from: "index"; key: string; raw: RawBackground }
    | { from: "tile" };

  function resolveBackground(
    mapId: number,
    backgroundId: number,
  ): BackgroundSource | undefined {
    const keys = backgroundKeys(mapId, backgroundId);
    for (const key of keys) {
      const raw = backgroundIndex.get(key);
      if (raw !== undefined) return { from: "index", key, raw };
    }
    const tile = entries.ground.get(backgroundId);
    if (tile !== undefined && tile.info.isBackground !== true) {
      return { from: "tile" };
    }
    warnOnce(
      `background:${keys.join("|")}`,
      `tiles: no hay fondo ${backgroundId} para el mapa ${mapId}`,
    );
    return undefined;
  }

  async function load(
    layer: TileLayer,
    ids: Iterable<number>,
    owner?: object,
  ): Promise<void> {
    const list = [...ids];
    if (!(await safeReady())) return;
    const pages = [...pagesOf(layer, list)];
    for (const page of pages) touch(page, owner);
    await Promise.all(pages.map(loadPage));
    evict();
  }

  async function loadBackground(
    mapId: number,
    backgroundId: number,
    owner?: object,
  ): Promise<void> {
    if (backgroundId === 0 || !(await safeReady())) return;
    const source = resolveBackground(mapId, backgroundId);
    if (source === undefined) return;
    if (source.from === "tile") {
      await load("ground", [backgroundId], owner);
      return;
    }
    const image = imageOf(source.raw);
    touch(image, owner);
    await loadImage(image);
    evict();
  }

  function release(owner: object): void {
    const items = owned.get(owner);
    if (items === undefined) return;
    owned.delete(owner);
    for (const item of items) item.owners.delete(owner);
    evict();
  }

  function memory(): TileMemory {
    const out: TileMemory = { bytes: 0, pinnedBytes: 0, pages: 0, images: 0 };
    for (const item of resident) {
      out.bytes += item.bytes;
      if (item.owners.size > 0) out.pinnedBytes += item.bytes;
      if ("imageUrl" in item) out.pages++;
      else out.images++;
    }
    return out;
  }

  function texture(
    layer: TileLayer,
    id: number,
    frameOrVariant: number,
  ): Texture | undefined {
    if (!isReady) return undefined;
    const entry = entries[layer].get(id);
    const key = `texture:${layer}:${id}`;
    if (entry === undefined) {
      warnOnce(key, `tiles: no existe el ${layer} ${id}`);
      return undefined;
    }
    if (entry.info.isBackground === true) {
      warnOnce(
        key,
        `tiles: el ${layer} ${id} es un fondo suelto y no tiene textura de atlas`,
      );
      return undefined;
    }
    if (
      !Number.isInteger(frameOrVariant) ||
      frameOrVariant < 1 ||
      frameOrVariant > entry.info.frames
    ) {
      warnOnce(
        key,
        `tiles: el ${layer} ${id} tiene ${entry.info.frames} texturas y se pidió la ${frameOrVariant}`,
      );
      return undefined;
    }
    const name = entry.tex[frameOrVariant - 1];
    if (name === undefined) return undefined;
    return pageOfTexture.get(name)?.textures?.[name];
  }

  function background(
    mapId: number,
    backgroundId: number,
  ): BackgroundTexture | undefined {
    if (backgroundId === 0 || !isReady) return undefined;
    const source = resolveBackground(mapId, backgroundId);
    if (source === undefined) return undefined;

    const cacheKey =
      source.from === "index" ? source.key : `tile/${backgroundId}`;
    const cached = backgroundCache.get(cacheKey);
    if (cached !== undefined) return cached;

    let result: BackgroundTexture | undefined;
    if (source.from === "index") {
      const tex = images.get(source.raw.file)?.texture;
      if (tex !== undefined) {
        result = {
          key: source.key,
          texture: tex,
          originPx: source.raw.originPx,
          sizePx: source.raw.sizePx,
        };
      }
    } else {
      const tex = texture("ground", backgroundId, 1);
      if (tex !== undefined) {
        const width = tex.orig.width;
        const height = tex.orig.height;
        result = {
          key: cacheKey,
          texture: tex,
          originPx: [
            (tex.defaultAnchor?.x ?? 0) * width,
            (tex.defaultAnchor?.y ?? 0) * height,
          ],
          sizePx: [width, height],
        };
      }
    }
    if (result !== undefined) backgroundCache.set(cacheKey, result);
    return result;
  }

  return {
    ready,
    info: (layer, id) => (isReady ? entries[layer].get(id)?.info : undefined),
    load,
    loadBackground,
    release,
    memory,
    setCacheBudget(bytes) {
      cacheBudget = Number.isFinite(bytes) && bytes >= 0 ? bytes : cacheBudget;
      evict();
    },
    texture,
    background,
  };
}

/**
 * Biblioteca de suelos, objetos y fondos (contrato C6, ampliación de lectura del sprint 12).
 * Lee `assets-out/tiles/tiles.json`, `tiles/atlas/{ground,object}-<n>.json` y
 * `backgrounds/index.json` tal como los publica el sprint 07. Semántica completa en
 * `packages/world/README.md`, «Biblioteca de tiles».
 */

import type { Texture } from "pixi.js";

export type TileLayer = "ground" | "object";

/**
 * Clase del símbolo. `tiles.json` guarda `kind` más `child: true`; la biblioteca los traduce:
 * `random_variant` + `child` = `random_child` y `anim_loop` + `child` = `anim_child`.
 */
export type TileKind =
  | "static"
  | "random_variant"
  | "random_child"
  | "stop_multi"
  | "anim_loop"
  | "anim_child"
  | "procedural";

export interface TileInfo {
  kind: TileKind;
  /**
   * Texturas direccionables `1..frames` (= longitud de `tex` en `tiles.json`): 1 en `static` y
   * `procedural`, las pendientes o estados en `stop_multi`, los frames en `anim_*`, las variantes
   * en `random_*`. Un fondo suelto (`isBackground`) tiene 1.
   */
  frames: number;
  /** Solo `random_variant` y `random_child`; igual a `frames`. */
  variants?: number;
  /** Solo `anim_loop` y `anim_child`: 60. */
  fps?: number;
  /**
   * Caja recortada del frame 1 en px de Flash (`origin` y `sizePx` de `tiles.json`): `originPx`
   * es el (0,0) del símbolo medido desde la esquina superior izquierda de esa caja. Sirve para el
   * área de clic y para diagnóstico; **no** es el ancla de los sprites (cada textura trae la suya
   * en `texture.defaultAnchor`).
   */
  originPx: readonly [number, number];
  sizePx: readonly [number, number];
  /** Solo suelos: el símbolo es un fondo suelto de `backgrounds/` y no está en los atlas. */
  isBackground?: boolean;
  /**
   * Solo objetos: también publicado en modo piezas en `tiles/composed/<id>/` (índice
   * `tiles/composed/index.json`, sprint 13 T9). Con `sprites`, `MapRenderer` lo dibuja con un
   * `PartsClip` y `preloadMap` no pide sus frames horneados (T10); sin `sprites`, se dibuja
   * horneado como cualquier `anim_*`. `load` sigue cargando lo que se le pida.
   */
  composed?: true;
}

/** Textura de un fondo de mapa, lista para colocarse con ancla (0,0). */
export interface BackgroundTexture {
  /** Clave usada en `backgrounds/index.json` (`"341"`, `"ground/20694"`) o `"tile/<id>"` si sale del atlas. */
  key: string;
  texture: Texture;
  /** (0,0) del símbolo desde la esquina superior izquierda de la imagen, px de Flash. */
  originPx: readonly [number, number];
  /** Tamaño en px de Flash al que se dibuja la imagen (puede no ser proporcional a la textura). */
  sizePx: readonly [number, number];
}

/**
 * Carga de bajo nivel, inyectable para los tests (sin WebGL). La implementación por defecto usa
 * `Assets` y `Spritesheet` de Pixi v8. Las URL son absolutas (`baseUrl` + ruta relativa).
 */
export interface TileLoader {
  json(url: string): Promise<unknown>;
  /** Página de atlas: imagen `imageUrl` + datos ya leídos de su `.json` (formato spritesheet de Pixi). */
  atlas(imageUrl: string, data: unknown): Promise<Record<string, Texture>>;
  /** Imagen suelta (`backgrounds/*.webp`). */
  image(url: string): Promise<Texture>;
  /**
   * Libera la memoria de vídeo de lo que devolvió `atlas` (con su `imageUrl`) o `image` (con su
   * `url`). Opcional: sin él, la biblioteca olvida las texturas pero no puede liberarlas.
   */
  release?(url: string): void;
}

export interface TileLibraryOptions {
  loader?: TileLoader;
  /** Avisos (una vez por clave); por defecto `console.warn`. */
  warn?: (message: string) => void;
  /**
   * Bytes de vídeo que pueden ocupar las páginas y fondos que no usa ningún dueño (caché de los
   * mapas recientes); por defecto `DEFAULT_TILE_CACHE_BYTES`. Lo que tiene dueño no cuenta y
   * nunca se descarga.
   */
  cacheBudgetBytes?: number;
}

/** Memoria de vídeo de la biblioteca (diagnóstico; bytes RGBA de las imágenes subidas). */
export interface TileMemory {
  bytes: number;
  /** De esos, los de páginas y fondos con algún dueño. */
  pinnedBytes: number;
  pages: number;
  images: number;
}

export interface TileLibrary {
  /**
   * Lee `tiles/tiles.json`, `backgrounds/index.json` y los `.json` de todas las páginas de atlas
   * (datos, unos 4 MB; sin imágenes). Idempotente. Hasta que resuelve, `info` devuelve `undefined`.
   */
  ready(): Promise<void>;
  info(layer: TileLayer, id: number): TileInfo | undefined;
  /**
   * Carga las imágenes de las páginas que contienen alguna textura de esos ids (todas sus
   * texturas). Cada página se pide una sola vez mientras esté cargada, también con llamadas
   * concurrentes. Con `owner`, las páginas quedan retenidas por él hasta `release(owner)` (se
   * retienen al llamar, antes de cargar); sin dueño, pueden descargarse en cuanto la caché se
   * llene. Nunca rechaza: un id desconocido se ignora y un fallo de red se avisa una vez y deja
   * esas texturas en `undefined`.
   */
  load(layer: TileLayer, ids: Iterable<number>, owner?: object): Promise<void>;
  /** Como `load`, para el fondo que resuelve `background(mapId, backgroundId)`. */
  loadBackground(
    mapId: number,
    backgroundId: number,
    owner?: object,
  ): Promise<void>;
  /**
   * Suelta todo lo que `owner` pidió con `load` y `loadBackground`. Lo que queda sin dueño pasa a
   * la caché; si la caché supera `cacheBudgetBytes`, se descarga lo usado hace más tiempo (y una
   * petición posterior lo vuelve a leer). Revisión final del sprint 12, pregunta 23.
   */
  release(owner: object): void;
  memory(): TileMemory;
  /**
   * Sprint 38 (T5): nuevo techo de la caché de lo que no tiene dueño, en bytes de vídeo; si ya
   * se pasa, descarga lo usado hace más tiempo en el acto.
   */
  setCacheBudget(bytes: number): void;
  /**
   * Textura `frameOrVariant` (1-based) del símbolo, síncrona. `undefined` si el id no existe o es
   * un fondo suelto, si el índice está fuera de `1..frames` (avisan una vez por capa e id) o si su
   * página aún no se cargó (sin aviso).
   */
  texture(
    layer: TileLayer,
    id: number,
    frameOrVariant: number,
  ): Texture | undefined;
  /**
   * Fondo del mapa (regla de resolución en el README, «Fondos»), síncrono tras
   * `loadBackground`. `undefined` si `backgroundId == 0`, si no existe (aviso una vez) o si no se
   * cargó.
   */
  background(
    mapId: number,
    backgroundId: number,
  ): BackgroundTexture | undefined;
}

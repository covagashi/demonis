/**
 * Biblioteca de sprites (contrato C6, ampliación de lectura del sprint 13, T1). Lee lo que publica
 * el sprint 08 (`tools/pipeline/src/sprites/README.md` §9 y §12; esquema
 * `tools/pipeline/schemas/sprite-meta.schema.json`): `meta.json.gz` (schema 2) y `atlas-<n>.json`
 * de `sprites/`, `riders/`, `creatures/`, `auras/` y `tiles/composed/` (sprint 13 T9), y
 * `accessories/<símbolo>/meta.json`. `@dc/assets-runtime` no puede importar `tools/pipeline`: los
 * tipos de abajo son la vista de runtime que produce `adapters/sprint08.ts` (T5), la única
 * conversión desde el JSON publicado. Semántica: `packages/world/README.md`, sección «Actores».
 *
 * Decisión de T1 (pregunta 13-8): las pistas no se expanden al cargar; `track[f] -> poses ->
 * places -> mats/cxs` se resuelve al dibujar.
 */

import type { Texture } from "pixi.js";

/** Carpeta de origen: `sprites/`, `riders/`, `creatures/`, `auras/` o `tiles/composed/`. */
export type SpriteKind = "sprite" | "rider" | "creature" | "aura" | "object";
export type SpriteMode = "parts" | "baked";
/** `[a, b, c, d, tx, ty]`, convención de Pixi; tx y ty en px de Flash. */
export type Matrix6 = readonly [number, number, number, number, number, number];
/** `canal' = canal * mul + add` por canal RGBA; `mul` factor (1 = identidad), `add` en -255..255. */
export interface ColorTransform {
  mul: readonly [number, number, number, number];
  add: readonly [number, number, number, number];
}
export type Zone = 1 | 2 | 3;
/** `self`: colores del actor; `mount`: los de su montura (o los del actor si no tiene). */
export type ZoneSource = "self" | "mount";
export type AccessorySlot = 0 | 1 | 2 | 3 | 4;
/** `[xMin, xMax, yMin, yMax]` en px de Flash. */
export type Bounds = readonly [number, number, number, number];
export type Point2 = readonly [number, number];

// ---- Partes (claves de `parts`, tal cual las publica el sprint 08) ----

/** Clave `<id>` o `<id>r<ratio>`: textura `tex`; `res` (1,5..4) = rasterizada a `2 * res`. */
export interface PlainPieceDef {
  tex: string;
  res?: number;
}
/** Clave `<id>[r<ratio>]z<zona>[m]`: textura y máscara blanca `mask` (misma `res`). */
export interface ZonedPieceDef {
  tex: string;
  res?: number;
  mask: string;
  zone: Zone;
  zoneSource: ZoneSource;
}
/** Clave `h<id>`: hueco de accesorio. */
export interface HoleDef {
  accessorySlot: AccessorySlot;
  side: string;
  /** Nombre de instancia de una sub hermana de 2+ frames (cabeza sin pelo bajo el sombrero). */
  hide?: string;
  /** Mascota que no se espeja: usar `mf` en las direcciones 3, 4 y 7. */
  fix?: true;
}
/** Clave `c<id>`: anclaje del jinete (`GAC.registerChevauchor`). */
export interface RiderAnchorDef {
  chevauchor: true;
}
/** Clave `k<id>`: anclaje del personaje llevado (sprint 18). */
export interface CarriedAnchorDef {
  carried: true;
}
export type PartDef =
  | PlainPieceDef
  | ZonedPieceDef
  | HoleDef
  | RiderAnchorDef
  | CarriedAnchorDef;

// ---- Colocaciones empaquetadas (README de sprites §12) ----

/** Pieza, hueco o anclaje. `m`, `mf`, `ml` son índices en `mats`; `cx`, índice en `cxs`. */
export interface PiecePlace {
  d: string;
  part: string;
  m: number;
  cx?: number;
  /** clipDepth: máscara de las hermanas con profundidad en (propia, clip]; no se pinta. */
  clip?: number;
  blend?: number;
  mf?: number;
  ml?: number;
}
/** Sublínea animada con cabeza lectora propia (`subs[sub]`); misma `(d, sub, i)` = misma instancia. */
export interface SubPlace {
  d: string;
  sub: string;
  i: number;
  m: number;
  cx?: number;
  clip?: number;
  blend?: number;
  name?: string;
  zone?: Zone;
  zoneSource?: ZoneSource;
}
export type Place = PiecePlace | SubPlace;

/**
 * Tabla de colocaciones (sprint 57, T3). La meta de un sprite grande trae más de cien mil; desde el
 * worker llegan empaquetadas en arrays tipados y cada una se decodifica la primera vez que se pide.
 */
export interface PlaceTable {
  readonly length: number;
  get(index: number): Place | undefined;
}
/** Índices en `places` de una pose, en orden de pintado (`readonly number[]` o `Int32Array`). */
export type PoseIndices = Readonly<ArrayLike<number>> & Iterable<number>;
export interface PoseTable {
  readonly length: number;
  get(index: number): PoseIndices | undefined;
}

// ---- Eventos de la línea de tiempo (README de sprites §6 y §9) ----

export interface LastAnimAtom {
  k: "lastAnim";
  eq: string;
  not?: true;
}
export interface RandomAtom {
  k: "random";
  draw: number;
  n: number;
  op: "==" | "<" | ">";
  v: number;
  not?: true;
}
export interface OpaqueAtom {
  k: "opaque";
  not?: true;
}
export type CondAtom = LastAnimAtom | RandomAtom | OpaqueAtom;
/** Conjunción no vacía. */
export type Cond = readonly [CondAtom, ...CondAtom[]];

export type TimelineEvent =
  | { f: number; type: "sound"; id: string; cond?: Cond }
  | { f: number; type: "end"; cond?: Cond }
  | { f: number; type: "anim"; name: string; cond?: Cond }
  | {
      f: number;
      type: "goto";
      frame: number;
      label?: string;
      play: boolean;
      span?: number;
      draw?: number;
      cond?: Cond;
    }
  | { f: number; type: "stop"; cond?: Cond }
  | { f: number; type: "play"; cond?: Cond };

// ---- Líneas de tiempo ----

/**
 * Lo que necesita el reproductor (`AnimPlayer` de `@dc/world`, T4) de cualquier línea de tiempo.
 * `loopFrom`: frame al que se vuelve tras el último; ausente = 0 (MovieClip normal); `null` = se
 * queda en el último (horneados que terminan con `anim`).
 */
export interface PlayableTimeline {
  frames: number;
  deadFrames: number;
  loops: Readonly<Record<string, number>>;
  events: readonly TimelineEvent[];
  loopFrom?: number | null;
}
/** Animación o sub en modo piezas: `track[f]` = índice en `poses`. */
export interface PartsTimeline extends PlayableTimeline {
  boundsPx: Bounds;
  track: readonly number[];
}
export interface PartsAnim extends PartsTimeline {
  /** `anim` sin condición del último frame, en minúsculas, o `null`. */
  next: string | null;
}
/** Tick horneado: textura `tex` con el (0,0) del export en `origin` (px de Flash). */
export interface BakedFrame {
  tex: string;
  origin: Point2;
}
/** Animación horneada: `deadFrames = 0`, `loops = {}`, eventos sin `cond` (`sound`, `end`, `anim`). */
export interface BakedAnim extends PlayableTimeline {
  next: string | null;
  boundsPx: Bounds;
  bakedFrames: readonly BakedFrame[];
}

interface SpriteMetaBase {
  gfxId: number;
  kind: SpriteKind;
  special: boolean;
  /** Clave sin la letra de dirección -> letras presentes en orden `SRFLB`. */
  dirs: Readonly<Record<string, string>>;
  /** `atlas-<n>.json` de la carpeta, en orden. */
  atlases: readonly string[];
  /**
   * Nombre de animación en minúsculas -> clave real de `anims` (el Flash pide en minúsculas y hay
   * exports como `DieL_Back`). Si dos claves solo difieren en mayúsculas, gana la primera.
   */
  animKeys: ReadonlyMap<string, string>;
}
export interface PartsSpriteMeta extends SpriteMetaBase {
  mode: "parts";
  parts: Readonly<Record<string, PartDef>>;
  subs: Readonly<Record<string, PartsTimeline>>;
  anims: Readonly<Record<string, PartsAnim>>;
  /** Matrices únicas, 6 números por matriz (`k` -> `mats[6k .. 6k+5]`). */
  mats: Float32Array;
  cxs: readonly ColorTransform[];
  places: PlaceTable;
  /** Frames únicos: índices en `places` en orden de pintado. */
  poses: PoseTable;
}
export interface BakedSpriteMeta extends SpriteMetaBase {
  mode: "baked";
  anims: Readonly<Record<string, BakedAnim>>;
}
/** Vista de runtime de `meta.json.gz` (la produce `adaptSpriteMeta`, T5). */
export type SpriteMeta = PartsSpriteMeta | BakedSpriteMeta;

/** Textura de un lado de un accesorio con el (0,0) del símbolo en `origin`. */
export interface SideTex {
  tex: string;
  origin: Point2;
}
/** `accessories/<símbolo>/meta.json` (schema 1). */
export interface AccessoryMeta {
  /** `<tipo>_<gfx>`. */
  symbol: string;
  type: number;
  gfx: number;
  atlases: readonly string[];
  /** Textura del frame 0, para una etiqueta que no existe (`gotoAndStop` se queda en el 1). */
  default: SideTex;
  /** Etiqueta (`R`, `L`, `WR`, `R3`...) -> textura del primer frame de la etiqueta. */
  sides: Readonly<Record<string, SideTex>>;
}

// ---- Carga ----

/**
 * Carga de bajo nivel, inyectable en los tests (sin WebGL). URL absolutas (`baseUrl` + ruta).
 * `json` y `gzipJson` resuelven `null` con HTTP 404 y rechazan con cualquier otro fallo.
 */
export interface SpriteLoader {
  json(url: string): Promise<unknown | null>;
  /** `meta.json.gz`: gzip con `DecompressionStream("gzip")` (o zlib) y `JSON.parse`. */
  gzipJson(url: string): Promise<unknown | null>;
  /**
   * Sprint 57, T3: `meta.json.gz` descomprimida, leída y adaptada fuera del hilo principal (un
   * worker). `null` con HTTP 404, `{ error }` si la meta no es válida. Sin este método, la
   * biblioteca usa `gzipJson` y adapta en el hilo principal.
   */
  spriteMeta?(url: string): Promise<SpriteMetaResult | null>;
  /** Página de atlas (formato spritesheet de Pixi, `meta.scale = "2"`). */
  atlas(
    imageUrl: string,
    data: unknown,
    options: { mipmaps: boolean },
  ): Promise<Record<string, Texture>>;
  /** Libera la memoria de vídeo de una página (`Assets.unload`). */
  release?(imageUrl: string): void;
}

export type SpriteMetaResult = { meta: SpriteMeta } | { error: string };

export interface SpriteLibraryOptions {
  loader?: SpriteLoader;
  /** Avisos, una vez por clave; por defecto `console.warn`. */
  warn?: (message: string) => void;
  /** Bytes de vídeo de páginas sin dueño (caché LRU); por defecto `DEFAULT_SPRITE_CACHE_BYTES`. */
  cacheBudgetBytes?: number;
  /** Mipmaps en las páginas de sprites y accesorios; por defecto `DEFAULT_SPRITE_MIPMAPS`. */
  mipmaps?: boolean;
}

/** Memoria de la biblioteca (diagnóstico; bytes RGBA de las páginas subidas, más 1/3 con mipmaps). */
export interface SpriteMemory {
  bytes: number;
  pinnedBytes: number;
  pages: number;
  /** Metas en memoria (sprites y accesorios). */
  metas: number;
}

/**
 * Biblioteca de sprites y accesorios (C6, sprint 13). Memoria de vídeo como `TileLibrary`
 * (revisión final del sprint 12): lo pedido con `owner` queda retenido hasta `release(owner)`; lo
 * que no retiene nadie va a una caché LRU de `cacheBudgetBytes` y se descarga (`release` del
 * cargador) al pasarse. La granularidad es la **página de atlas por animación**: `loadAnims` solo
 * sube las páginas que contienen alguna textura de esas animaciones (y de sus subs).
 */
export interface SpriteLibrary {
  /**
   * `meta.json.gz` y los `.json` de sus páginas (sin imágenes) de `<carpeta>/<gfxId>/`. `null` si
   * no existe (404: se recuerda y no se vuelve a pedir en la sesión); otro fallo avisa una vez,
   * resuelve `null` y no se recuerda. Peticiones concurrentes comparten la promesa. Nunca rechaza.
   */
  load(kind: SpriteKind, gfxId: number): Promise<SpriteMeta | null>;
  /** Síncrono: la meta si ya cargó, `null` si no existe y `undefined` si no se pidió o está en curso. */
  meta(kind: SpriteKind, gfxId: number): SpriteMeta | null | undefined;
  /**
   * Carga (si hace falta `load`) y sube las páginas con las texturas de `anims` (claves de
   * `anims` o nombres en minúsculas; las que no existen se ignoran), reteniéndolas a nombre de
   * `owner` desde la llamada. Nunca rechaza.
   */
  loadAnims(
    kind: SpriteKind,
    gfxId: number,
    anims: readonly string[],
    owner: object,
  ): Promise<void>;
  /** Textura del atlas del sprite (`p3`, `p79m`, `f12`...); `undefined` si su página no está subida. */
  texture(kind: SpriteKind, gfxId: number, tex: string): Texture | undefined;
  /** `accessories/<symbol>/meta.json` y su página, retenida por `owner`. `null` si no existe. */
  accessory(symbol: string, owner: object): Promise<AccessoryMeta | null>;
  /** Textura de una etiqueta (`SideTex.tex`) del accesorio; `undefined` si no está subida. */
  accessoryTexture(symbol: string, tex: string): Texture | undefined;
  /** Suelta lo retenido por `owner` (lo compartido con otros dueños sigue retenido). */
  release(owner: object): void;
  memory(): SpriteMemory;
  /**
   * Sprint 38 (T5): nuevo techo de la caché de lo que no tiene dueño, en bytes de vídeo; si ya
   * se pasa, descarga lo usado hace más tiempo en el acto.
   */
  setCacheBudget(bytes: number): void;
}

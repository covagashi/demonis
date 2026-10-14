/**
 * Contrato del sprint 08 (T1): tipos de `meta.json` de sprites, jinetes,
 * criaturas, auras y accesorios, escritos a mano desde
 * `tools/pipeline/schemas/{sprite-meta,accessory-meta}.schema.json` (fuente de
 * verdad). `test/unit/sprites-schema.test.ts` comprueba que coinciden.
 *
 * Semántica de cada campo: `src/sprites/README.md`. Unidades: px de Flash;
 * matrices `[a, b, c, d, tx, ty]` (convención Pixi).
 */
import type { CxForm, Matrix6 } from "../swf/types";

export type { Matrix6 };

/**
 * Versión del formato publicado (`meta.json.gz`). 2 = pistas empaquetadas (revisión T8): tablas
 * `mats`, `cxs`, `places` y `poses` compartidas por fichero (README §12).
 */
export const SPRITE_META_SCHEMA = 2 as const;
/** `accessories/<símbolo>/meta.json` no cambia de formato. */
export const ACCESSORY_META_SCHEMA = 1 as const;
/** Fichero publicado de sprites, jinetes, criaturas y auras: JSON comprimido con gzip. */
export const SPRITE_META_FILE = "meta.json.gz";
/** Decimales de `mats`: a, b, c y d con 4; tx y ty (px de Flash) con 2. */
export const MAT_DECIMALS = [4, 4, 4, 4, 2, 2] as const;
/** Todas las líneas de tiempo se reproducen a 60 fps (TRIPLEFRAMERATE, A §0). */
export const PLAY_FPS = 60 as const;
/** Límite de ticks grabados por animación horneada (README §8). */
export const BAKE_MAX_TICKS = 600;
/** Límite de caminos por script de frame (README §6.1). */
export const MAX_PATHS_PER_FRAME = 64;
/** Saltos `goto` encadenados por tick en runtime (README §9). */
export const MAX_GOTO_CHAIN = 8;

// ---------------------------------------------------------------------------
// meta.json (público)
// ---------------------------------------------------------------------------

/** `object`: objeto animado de mapa compuesto por piezas (`tiles/composed/<id>/`, sprint 13 T9). */
export type SpriteKind = "sprite" | "rider" | "creature" | "aura" | "object";
export type SpriteMode = "parts" | "baked";
export type SpecialReason =
  | "opaqueCondition"
  | "computedGoto"
  | "pathLimit"
  | "clipAction"
  | "script"
  | "zoneVariable"
  | "nonLiteralSound";
export const SPECIAL_REASONS: readonly SpecialReason[] = [
  "opaqueCondition",
  "computedGoto",
  "pathLimit",
  "clipAction",
  "script",
  "zoneVariable",
  "nonLiteralSound",
];

export type Zone = 1 | 2 | 3;
export type ZoneSource = "self" | "mount";
export type AccessorySlot = 0 | 1 | 2 | 3 | 4;
/** `[xMin, xMax, yMin, yMax]` en px de Flash. */
export type Bounds = [number, number, number, number];
export type Point = [number, number];

/** Transformación de color compuesta: `canal' = canal * mul + add` (RGBA). */
export interface CxJson {
  /** factor por canal, 1 = identidad (mul 8.8 / 256), 6 decimales */
  mul: [number, number, number, number];
  /** suma por canal en unidades de canal, entero -255..255 */
  add: [number, number, number, number];
}

/** Clave `<id>` o `<id>r<ratio>`. */
export interface PlainPiece {
  /** textura `p<id>[r<ratio>]` del atlas */
  tex: string;
  /**
   * resolución de la textura respecto a la escala 2 del atlas (1,5..4, pasos de 0,5): la pieza se
   * rasterizó a escala `2 * res` porque alguna colocación la amplía; el runtime escala el sprite
   * por `1 / res` (revisión T8). Sin `res`, 1.
   */
  res?: number;
}
/** Clave `<id>[r<ratio>]z<zona>[m]`. */
export interface ZonedPiece {
  tex: string;
  /** como `PlainPiece.res`; la máscara tiene la misma resolución */
  res?: number;
  /** máscara blanca `p<id>[r<ratio>]m` (RGB = 255, alfa original) */
  mask: string;
  zone: Zone;
  zoneSource: ZoneSource;
}
/** Clave `h<id>`: hueco de accesorio (sin textura). */
export interface HolePart {
  accessorySlot: AccessorySlot;
  /** `R`, `L`, `WR`, `WL`... (etiqueta base del accesorio) */
  side: string;
  /** nombre de instancia de una sub hermana de 2+ frames (README §5) */
  hide?: string;
  /** mascota que no se espeja: usar `mf` en las direcciones 3, 4 y 7 */
  fix?: true;
}
/** Clave `c<id>`: anclaje del jinete (`GAC.registerChevauchor`). */
export interface ChevauchorAnchor {
  chevauchor: true;
}
/** Clave `k<id>`: anclaje del personaje llevado (`GAC.registerCarried`). */
export interface CarriedAnchor {
  carried: true;
}
export type PartDef =
  | PlainPiece
  | ZonedPiece
  | HolePart
  | ChevauchorAnchor
  | CarriedAnchor;

export const PART_KEY_RE = /^([0-9]+(r[0-9]+)?(z[123]m?)?|[hck][0-9]+)$/;
export const PLAIN_PIECE_KEY_RE = /^[0-9]+(r[0-9]+)?$/;
export const ZONED_PIECE_KEY_RE = /^[0-9]+(r[0-9]+)?z([123])(m?)$/;
export const DEPTH_PATH_RE = /^[0-9]+(\.[0-9]+)*$/;

/** Colocación de una pieza, un hueco o un anclaje en `track[f]`. */
export interface PiecePlacement {
  /** ruta de profundidades desde la raíz de la línea de tiempo (`"5.1"`) */
  d: string;
  /** clave de `parts` */
  part: string;
  /** matriz compuesta hasta la raíz del export */
  m: Matrix6;
  cx?: CxJson;
  /** clipDepth: máscara de las hermanas con profundidad en (propia, clip] */
  clip?: number;
  /** blendMode de Flash (2..14), solo si no es normal */
  blend?: number;
  /** solo huecos con `fix`: `m` con la tx local del hueco cambiada de signo */
  mf?: Matrix6;
  /** solo anclajes: matriz local de la instancia respecto a su padre */
  ml?: Matrix6;
}
/** Colocación de una sublínea de tiempo animada (`subs[sub]`). */
export interface SubPlacement {
  d: string;
  /** clave de `subs` (id de carácter) */
  sub: string;
  /** serie de la instancia: misma (d, sub, i) entre frames = misma cabeza lectora */
  i: number;
  m: Matrix6;
  cx?: CxJson;
  clip?: number;
  blend?: number;
  /** nombre de instancia, solo si es destino de `hide` */
  name?: string;
  /** zona heredada de un antepasado: se aplica a todo lo que dibuja la sub */
  zone?: Zone;
  zoneSource?: ZoneSource;
}
export type TrackPlacement = PiecePlacement | SubPlacement;

/** `_parent.lastAnimation === eq` (o `!==` con `not`). */
export interface LastAnimAtom {
  k: "lastAnim";
  eq: string;
  not?: true;
}
/** `random(n) <op> v` sobre la tirada `draw` del script (o su negación). */
export interface RandomAtom {
  k: "random";
  draw: number;
  n: number;
  op: "==" | "<" | ">";
  v: number;
  not?: true;
}
/** Condición no reconocida: vale falso (con `not`, verdadero). */
export interface OpaqueAtom {
  k: "opaque";
  not?: true;
}
export type CondAtom = LastAnimAtom | RandomAtom | OpaqueAtom;
/** Conjunción no vacía. */
export type Cond = [CondAtom, ...CondAtom[]];

export interface SoundEvent {
  f: number;
  type: "sound";
  /** id de `SOMA.playSound` tal cual (el runtime lo pasa a mayúsculas para AUEC) */
  id: string;
  cond?: Cond;
}
export interface EndEvent {
  f: number;
  type: "end";
  cond?: Cond;
}
export interface AnimEvent {
  f: number;
  type: "anim";
  /** siempre en minúsculas */
  name: string;
  cond?: Cond;
}
export interface GotoEvent {
  f: number;
  type: "goto";
  /** destino 0-based (con `span`: destino = frame + r, r en [0, span)) */
  frame: number;
  label?: string;
  play: boolean;
  span?: number;
  draw?: number;
  cond?: Cond;
}
/** Solo hechizos (sprint 09): `removeMovieClip`; `up` = saltos de `_parent` (`this` = 0) o null. */
export interface RemoveEvent {
  f: number;
  type: "remove";
  up: number | null;
  cond?: Cond;
}
export interface StopEvent {
  f: number;
  type: "stop";
  cond?: Cond;
}
export interface PlayEvent {
  f: number;
  type: "play";
  cond?: Cond;
}
export type TimelineEvent =
  | SoundEvent
  | EndEvent
  | RemoveEvent
  | AnimEvent
  | GotoEvent
  | StopEvent
  | PlayEvent;

/** Evento de un tick horneado: sin `cond`, `goto`, `stop` ni `play`. */
export type BakedEvent =
  | { f: number; type: "sound"; id: string }
  | { f: number; type: "end" }
  /** solo hechizos: `scope` "effect" borra todo el efecto, "clip" un clip anidado */
  | { f: number; type: "remove"; scope: "effect" | "clip" }
  | { f: number; type: "anim"; name: string };

/** Línea de tiempo en modo piezas (animación o sub). */
export interface PartsTimeline {
  /** último frame alcanzable + 1 */
  frames: number;
  /** frames del SWF tras el último alcanzable (frameCount = frames + deadFrames) */
  deadFrames: number;
  /** etiqueta -> frame (solo índices < frames) */
  loops: Record<string, number>;
  boundsPx: Bounds;
  events: TimelineEvent[];
  /** track[f] = colocaciones del frame f en orden de pintado; length = frames */
  track: TrackPlacement[][];
}
export interface PartsAnim extends PartsTimeline {
  /** `anim` sin cond del frame frames-1, en minúsculas, o null */
  next: string | null;
}
export interface BakedFrame {
  /** textura `f<k>` (deduplicada por hash del PNG) */
  tex: string;
  /** posición del (0,0) del export dentro de la textura, px de Flash */
  origin: Point;
}
/** Animación horneada: reproducción grabada del escenario por defecto (README §8). */
export interface BakedAnim {
  /** ticks grabados */
  frames: number;
  /** tick al que se vuelve tras el último; null = se queda (terminó con `anim`) */
  loopFrom: number | null;
  /** siempre `{}` en modo horneado (se mantiene por uniformidad) */
  loops: Record<string, number>;
  next: string | null;
  boundsPx: Bounds;
  events: BakedEvent[];
  /** length = frames */
  bakedFrames: BakedFrame[];
}

interface SpriteMetaBase {
  schema: typeof SPRITE_META_SCHEMA;
  gfxId: number;
  kind: SpriteKind;
  sourceSha1: string;
  /** fps de cabecera del SWF, solo informativo */
  authorFps: number;
  playFps: typeof PLAY_FPS;
  special: boolean;
  /** obligatorio y no vacío si special */
  specialReasons?: SpecialReason[];
  /** ficheros `atlas-<n>.json` de la carpeta, en orden */
  atlases: string[];
  /** clave del export sin la letra de dirección -> letras presentes en orden SRFLB */
  dirs: Record<string, string>;
}
/**
 * Vista expandida del modo piezas: cada frame con sus colocaciones completas. Es lo que devuelve
 * `unpackSpriteMeta` y lo que usan el validador, la recomposición y los tests; no se publica tal
 * cual (ver `PackedPartsSpriteMeta`).
 */
export interface PartsSpriteMeta extends SpriteMetaBase {
  mode: "parts";
  parts: Record<string, PartDef>;
  subs: Record<string, PartsTimeline>;
  anims: Record<string, PartsAnim>;
}
export interface BakedSpriteMeta extends SpriteMetaBase {
  mode: "baked";
  parts: Record<string, never>;
  subs: Record<string, never>;
  anims: Record<string, BakedAnim>;
  /** tablas del modo piezas, siempre vacías en modo horneado (uniformidad del formato) */
  mats: [];
  cxs: [];
  places: [];
  poses: [];
}
/** Meta en memoria (modo piezas expandido o modo horneado). */
export type SpriteMeta = PartsSpriteMeta | BakedSpriteMeta;

// --- formato publicado (schema 2) -------------------------------------------

/** Colocación de pieza empaquetada: matrices y color por índice en las tablas del fichero. */
export interface PackedPiecePlacement {
  d: string;
  part: string;
  /** índice k en `mats` (la matriz es mats[6k .. 6k+5]) */
  m: number;
  /** índice en `cxs` */
  cx?: number;
  clip?: number;
  blend?: number;
  mf?: number;
  ml?: number;
}
export interface PackedSubPlacement {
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
export type PackedPlacement = PackedPiecePlacement | PackedSubPlacement;
export interface PackedTimeline extends Omit<PartsTimeline, "track"> {
  /** track[f] = índice en `poses` del frame f; length = frames */
  track: number[];
}
export interface PackedAnim extends PackedTimeline {
  next: string | null;
}
/** Modo piezas tal como se publica (README §12). */
export interface PackedPartsSpriteMeta extends SpriteMetaBase {
  mode: "parts";
  parts: Record<string, PartDef>;
  subs: Record<string, PackedTimeline>;
  anims: Record<string, PackedAnim>;
  /** matrices únicas, 6 números por matriz, redondeadas con `MAT_DECIMALS` */
  mats: number[];
  /** transformaciones de color únicas */
  cxs: CxJson[];
  /** colocaciones únicas */
  places: PackedPlacement[];
  /** frames únicos: índices en `places` en orden de pintado */
  poses: number[][];
}
/** Contenido de `meta.json.gz`. */
export type SpriteMetaFile = PackedPartsSpriteMeta | BakedSpriteMeta;

export interface SideTex {
  /** nombre de la textura en el atlas: la etiqueta, o `_0` para el frame 0 sin etiqueta propia */
  tex: string;
  origin: Point;
}
export interface AccessoryMeta {
  schema: typeof ACCESSORY_META_SCHEMA;
  /** `<tipo>_<gfx>` */
  symbol: string;
  type: number;
  gfx: number;
  /** en la cadena RSL `accessories.swf` -> `a1..a8` */
  inChain: boolean;
  /** fichero de origen (`a1.swf`...) */
  source: string;
  sourceSha1: string;
  atlases: string[];
  /** textura del frame 0, para `gotoAndStop` a una etiqueta que no existe */
  default: SideTex;
  /** etiqueta (`R`, `L`, `WR`, `R3`...) -> textura del primer frame de la etiqueta */
  sides: Record<string, SideTex>;
}

// ---------------------------------------------------------------------------
// Comprobación de claves contra el esquema (la usa sprites-schema.test.ts)
// ---------------------------------------------------------------------------

type RequiredKeys<T> = {
  [K in keyof T]-?: Record<never, never> extends Pick<T, K> ? never : K;
}[keyof T];
type OptionalKeys<T> = Exclude<keyof T, RequiredKeys<T>>;
type KeyCover<
  T,
  R extends readonly PropertyKey[],
  O extends readonly PropertyKey[],
> = [Exclude<RequiredKeys<T>, R[number]>] extends [never]
  ? [Exclude<OptionalKeys<T>, O[number]>] extends [never]
    ? unknown
    : { faltanOpcionales: Exclude<OptionalKeys<T>, O[number]> }
  : { faltanObligatorias: Exclude<RequiredKeys<T>, R[number]> };

export interface KeySpec {
  required: readonly string[];
  optional: readonly string[];
}

/**
 * Lista de claves de `T` comprobada por `tsc`: falla si falta alguna clave
 * obligatoria u opcional del tipo, o si sobra alguna.
 */
function keysOf<T>() {
  return <
    const R extends readonly (RequiredKeys<T> & string)[],
    const O extends readonly (OptionalKeys<T> & string)[],
  >(
    spec: { required: R; optional: O } & KeyCover<T, R, O>,
  ): KeySpec => ({ required: spec.required, optional: spec.optional });
}

/** Claves por definición del esquema (`$defs/<nombre>` o la raíz). */
export const TYPE_KEYS: Record<string, KeySpec> = {
  root: keysOf<PackedPartsSpriteMeta>()({
    required: [
      "mats",
      "cxs",
      "places",
      "poses",
      "schema",
      "gfxId",
      "kind",
      "sourceSha1",
      "authorFps",
      "playFps",
      "mode",
      "special",
      "atlases",
      "parts",
      "subs",
      "anims",
      "dirs",
    ],
    optional: ["specialReasons"],
  }),
  cx: keysOf<CxJson>()({ required: ["mul", "add"], optional: [] }),
  plainPiece: keysOf<PlainPiece>()({ required: ["tex"], optional: ["res"] }),
  zonedPiece: keysOf<ZonedPiece>()({
    required: ["tex", "mask", "zone", "zoneSource"],
    optional: ["res"],
  }),
  hole: keysOf<HolePart>()({
    required: ["accessorySlot", "side"],
    optional: ["hide", "fix"],
  }),
  chevauchorAnchor: keysOf<ChevauchorAnchor>()({
    required: ["chevauchor"],
    optional: [],
  }),
  carriedAnchor: keysOf<CarriedAnchor>()({
    required: ["carried"],
    optional: [],
  }),
  piecePlacement: keysOf<PackedPiecePlacement>()({
    required: ["d", "part", "m"],
    optional: ["cx", "clip", "blend", "mf", "ml"],
  }),
  subPlacement: keysOf<PackedSubPlacement>()({
    required: ["d", "sub", "i", "m"],
    optional: ["cx", "clip", "blend", "name", "zone", "zoneSource"],
  }),
  soundEvent: keysOf<SoundEvent>()({
    required: ["f", "type", "id"],
    optional: ["cond"],
  }),
  endEvent: keysOf<EndEvent>()({ required: ["f", "type"], optional: ["cond"] }),
  animEvent: keysOf<AnimEvent>()({
    required: ["f", "type", "name"],
    optional: ["cond"],
  }),
  gotoEvent: keysOf<GotoEvent>()({
    required: ["f", "type", "frame", "play"],
    optional: ["label", "span", "draw", "cond"],
  }),
  stopEvent: keysOf<StopEvent>()({
    required: ["f", "type"],
    optional: ["cond"],
  }),
  playEvent: keysOf<PlayEvent>()({
    required: ["f", "type"],
    optional: ["cond"],
  }),
  partsTimelineCore: keysOf<PackedTimeline>()({
    required: ["frames", "deadFrames", "loops", "boundsPx", "events", "track"],
    optional: [],
  }),
  partsAnim: keysOf<PackedAnim>()({
    required: [
      "frames",
      "deadFrames",
      "loops",
      "boundsPx",
      "events",
      "track",
      "next",
    ],
    optional: [],
  }),
  bakedFrame: keysOf<BakedFrame>()({
    required: ["tex", "origin"],
    optional: [],
  }),
  bakedAnim: keysOf<BakedAnim>()({
    required: [
      "frames",
      "loopFrom",
      "loops",
      "next",
      "boundsPx",
      "events",
      "bakedFrames",
    ],
    optional: [],
  }),
  lastAnimAtom: keysOf<LastAnimAtom>()({
    required: ["k", "eq"],
    optional: ["not"],
  }),
  randomAtom: keysOf<RandomAtom>()({
    required: ["k", "draw", "n", "op", "v"],
    optional: ["not"],
  }),
  opaqueAtom: keysOf<OpaqueAtom>()({ required: ["k"], optional: ["not"] }),
};

export const ACCESSORY_TYPE_KEYS: Record<string, KeySpec> = {
  root: keysOf<AccessoryMeta>()({
    required: [
      "schema",
      "symbol",
      "type",
      "gfx",
      "inChain",
      "source",
      "sourceSha1",
      "atlases",
      "default",
      "sides",
    ],
    optional: [],
  }),
  sideTex: keysOf<SideTex>()({ required: ["tex", "origin"], optional: [] }),
};

// ---------------------------------------------------------------------------
// Tipos internos de la etapa (T2-T8). No se publican en meta.json.
// ---------------------------------------------------------------------------

export type DirLetter = "S" | "R" | "F" | "L" | "B";
export const DIR_ORDER: readonly DirLetter[] = ["S", "R", "F", "L", "B"];
/** README §2. */
export const ANIM_EXPORT_RE = /^(.+?)(_C)?([SRFLB])(_Front|_Back)?$/;
/** Clave de animación de las auras (línea de tiempo raíz). */
export const ROOT_ANIM = "_root";

/** Export que es una animación (README §2). */
export interface AnimExport {
  name: string;
  charId: number;
  /** nombre base tal cual (`walk`, `emote_M1`) */
  base: string;
  carry: boolean;
  dir: DirLetter;
  layer: "" | "_Front" | "_Back";
  /** clave de `dirs`: base + `_C`? + capa */
  dirsKey: string;
}

/** README §4: hoja (textura), nodo (sin textura, se desciende) o sub animada. */
export type PlacementKind = "leaf" | "node" | "sub";

/** Colocación aplanada de T2 (antes de anotar). */
export interface Placement {
  kind: PlacementKind;
  d: string;
  charId: number;
  /** serie de la instancia en la profundidad de primer nivel de la ruta */
  inst: number;
  m: Matrix6;
  cx?: CxJson;
  clip?: number;
  /** solo morphs */
  ratio?: number;
  name?: string;
  blend?: number;
  /** la colocación traía filtros (PlaceObject3) */
  filters?: boolean;
  /** matriz local respecto al padre (la necesitan `mf` y `ml`) */
  local: Matrix6;
  /**
   * Matriz compuesta del padre (incluye la raíz `R`), sin redondear: `m = pm * local`.
   * Interna (T2): `mf` de T3 se calcula como `pm * local'`.
   */
  pm: Matrix6;
  /** nodo de botón (`DefineButton`), solo informativo */
  button?: true;
}

export interface FlatTimeline {
  timelineId: number;
  frameCount: number;
  /** frame -> etiqueta */
  labels: Map<number, string>;
  /** frames[f] en orden de pintado, f en [0, frameCount) */
  frames: Placement[][];
}

export interface FlatAnim extends FlatTimeline {
  exportName: string;
  exportId: number;
  /** transformación de los envoltorios colapsados (README §3) */
  root: { m: Matrix6; cx?: CxJson };
  /** la línea de tiempo es hija directa del export (habilita átomos lastAnim) */
  parentIsExport: boolean;
  /** profundidades de los envoltorios colapsados, unidas por `.` ("" si no hay) */
  wrapPath: string;
  /** algún envoltorio colapsado lleva filtros o modo de mezcla (no se representan en piezas) */
  wrapFilters?: true;
}

/** Anotación de T3 por instancia (`d` + `inst`). */
export interface PartAnnotation {
  zone?: Zone;
  zoneSource?: ZoneSource;
  hole?: HolePart;
  anchor?: "chevauchor" | "carried";
  /** sub destino de un `hide`: su colocación publica `name` */
  hideTarget?: true;
}

export type SpriteWarningCode =
  | "ignoredExport"
  | "caseCollision"
  | "missingTarget"
  | "hideTargetMissing"
  | "holeContent"
  | "filterIgnored"
  | "headBodyColorIgnored"
  | "labelMissing"
  | "bakeCap"
  | "morphUnsupported"
  | "textUnsupported"
  | "duplicateAccessory"
  | "ignoredCall"
  | "arakneEmpty"
  | "emptyPiece"
  | "gotoOutOfRange"
  | "buttonIgnored"
  | "oversizedTexture"
  | "bakedFallback";

export interface SpriteWarning {
  code: SpriteWarningCode;
  /** ruta relativa a RC */
  file: string;
  anim?: string;
  detail: string;
}

export interface Annotations {
  /** clave `${d}#${inst}` de la colocación anotada */
  byInstance: Map<string, PartAnnotation>;
  specialReasons: Set<SpecialReason>;
  warnings: SpriteWarning[];
}

/** Evento con su sitio de llamada (`<spriteId>:<frame>:<offset>`), para el test 9.6. */
export type TimelineEventInternal = TimelineEvent & { site: string };

export interface TimelineAnalysis {
  frames: number;
  deadFrames: number;
  loops: Record<string, number>;
  next: string | null;
  /** eventos de los frames [0, frames) */
  events: TimelineEventInternal[];
  /** sitios de sound/end/anim en frames muertos */
  deadEventSites: string[];
  specialReasons: Set<SpecialReason>;
  warnings: SpriteWarning[];
}

/** Transformación de color del parser del SWF (8.8), para conversiones. */
export type { CxForm };

export interface Rect {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
}

/** [a, b, c, d, tx, ty] convención Pixi: a..d redondeados a 6 decimales, tx/ty en px. */
export type Matrix6 = [number, number, number, number, number, number];

export interface CxForm {
  /** multiplicadores 8.8 (256 = 1.0); 4 canales con alfa, 3 sin alfa */
  mul: number[];
  /** sumas en unidades de canal; 4 con alfa, 3 sin alfa */
  add: number[];
}

export interface ClipAction {
  eventFlags: number;
  body: Uint8Array;
}

export interface PlaceRecord {
  depth: number;
  move: boolean;
  characterId?: number;
  className?: string;
  matrix?: Matrix6;
  cxform?: CxForm;
  ratio?: number;
  name?: string;
  clipDepth?: number;
  filtersPresent?: boolean;
  blendMode?: number;
  cacheAsBitmap?: boolean;
  clipActions?: ClipAction[];
}

export interface SpriteDef {
  id: number;
  /** frameCount declarado en el tag (o el real si es 0) */
  frameCount: number;
  /** lista de visualización tras cada ShowFrame (depth -> PlaceRecord) */
  frames: Map<number, PlaceRecord>[];
  /** etiquetas por frame (0-based) */
  labels: Map<number, string>;
  /** cuerpos de DoAction por frame, en orden de tag */
  frameActions: Map<number, Uint8Array[]>;
  /** acciones de clip por frame y profundidad */
  clipActions: Map<number, Map<number, ClipAction[]>>;
}

export interface ShapeInfo {
  kind: "shape";
  tag: number;
  boundsTwips: Rect;
  tagOffset: number;
  tagLength: number;
}

export interface MorphInfo {
  kind: "morph";
  tag: number;
  boundsTwips: Rect;
  tagOffset: number;
  tagLength: number;
}

export interface SpriteInfo {
  kind: "sprite";
  tag: number;
  sprite: SpriteDef;
  tagOffset: number;
  tagLength: number;
}

export interface BitmapInfo {
  kind: "bitmap";
  tag: number;
  width?: number;
  height?: number;
  format?: number;
  tagOffset: number;
  tagLength: number;
}

export interface SoundInfo {
  kind: "sound";
  tag: number;
  format: number;
  rateHz: number;
  is16bit: boolean;
  stereo: boolean;
  sampleCount: number;
  dataOffset: number;
  dataLength: number;
  tagOffset: number;
  tagLength: number;
}

export interface FontInfo {
  kind: "font";
  tag: number;
  name: string;
  tagOffset: number;
  tagLength: number;
}

export interface TextInfo {
  kind: "text" | "edittext" | "button";
  tag: number;
  boundsTwips?: Rect;
  tagOffset: number;
  tagLength: number;
}

export type CharacterInfo =
  | ShapeInfo
  | MorphInfo
  | SpriteInfo
  | BitmapInfo
  | SoundInfo
  | FontInfo
  | TextInfo;

export interface ImportEntry {
  url: string;
  id: number;
  name: string;
}

export interface SwfFile {
  signature: "FWS" | "CWS";
  version: number;
  fileLength: number;
  stageTwips: Rect;
  stagePx: [number, number];
  fps: number;
  frameCount: number;
  /** fichero descomprimido completo (cabecera + tags) */
  body: Buffer;
  firstTagOffset: number;
  characters: Map<number, CharacterInfo>;
  exports: Map<string, number>;
  imports: ImportEntry[];
  initActions: Map<number, Uint8Array>;
  sounds: Map<
    number,
    {
      format: number;
      rateHz: number;
      is16bit: boolean;
      stereo: boolean;
      sampleCount: number;
      dataOffset: number;
      dataLength: number;
    }
  >;
  bitmaps: Map<
    number,
    { tag: number; width?: number; height?: number; format?: number }
  >;
  root: SpriteDef;
}

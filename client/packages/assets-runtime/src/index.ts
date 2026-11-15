export const name = "@dc/assets-runtime";

export { adaptAccessoryMeta, adaptSpriteMeta } from "./adapters/sprint08";
export { adaptSpellFxMeta } from "./adapters/sprint09";
export { creatureFor } from "./creatures";
export type {
  AtlasFrame,
  ItemIconLibrary,
  ItemIconLibraryOptions,
  ItemIconLoader,
} from "./itemIcons";
export { atlasFrames, createItemIconLibrary } from "./itemIcons";
export type { ItemStatsExtra } from "./itemStatsExtra";
export { mergeItemStatsExtra } from "./itemStatsExtra";
export type {
  ModernDecor,
  ModernDecorOptions,
  ModernDecorSource,
} from "./modernDecor";
export {
  createModernDecorSource,
  MODERN_DECOR_DIR,
  MODERN_FOREGROUND_OBJECT,
  MODERN_SUN_OBJECT,
} from "./modernDecor";
export { attachPageRenderer } from "./pageTextures";
export { placeTableOf, poseTableOf } from "./placeTables";
export { createSpellFxLibrary } from "./spellFx";
export type {
  SpellFxBakedSymbol,
  SpellFxEvent,
  SpellFxFrame,
  SpellFxLibrary,
  SpellFxMeta,
  SpellFxProgram,
  SpellFxProgramSymbol,
  SpellFxSymbol,
  SpellFxSymbolName,
  TextureRef,
} from "./spellFxTypes";
export {
  animTextureNames,
  createSpriteLibrary,
  DEFAULT_SPRITE_CACHE_BYTES,
  DEFAULT_SPRITE_MIPMAPS,
  findAnim,
  matrixAt,
  SPRITE_META_CACHE_COUNT,
  spriteFolder,
} from "./sprites";
export type {
  AccessoryMeta,
  AccessorySlot,
  BakedAnim,
  BakedFrame,
  BakedSpriteMeta,
  Bounds,
  CarriedAnchorDef,
  ColorTransform,
  Cond,
  CondAtom,
  HoleDef,
  Matrix6,
  PartDef,
  PartsAnim,
  PartsSpriteMeta,
  PartsTimeline,
  PiecePlace,
  Place,
  PlaceTable,
  PlainPieceDef,
  PlayableTimeline,
  Point2,
  PoseIndices,
  PoseTable,
  RiderAnchorDef,
  SideTex,
  SpriteKind,
  SpriteLibrary,
  SpriteLibraryOptions,
  SpriteLoader,
  SpriteMemory,
  SpriteMeta,
  SpriteMetaResult,
  SpriteMode,
  SubPlace,
  TimelineEvent,
  Zone,
  ZonedPieceDef,
  ZoneSource,
} from "./spriteTypes";
export {
  backgroundKeys,
  createTileLibrary,
  DEFAULT_TILE_CACHE_BYTES,
  FRIGOST_BACKGROUND_MAP_RANGES,
} from "./tiles";
export type {
  BackgroundTexture,
  TileInfo,
  TileKind,
  TileLayer,
  TileLibrary,
  TileLibraryOptions,
  TileLoader,
  TileMemory,
} from "./tileTypes";

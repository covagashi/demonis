export const name = "@dc/world";

export {
  type ClientFrame,
  clientFrame,
  fitStage,
  type StageFit,
} from "./camera";
export {
  DAYLIGHT_DAY,
  type DaylightTint,
  daylightFor,
  sameDaylight,
} from "./daylight";
export {
  FX_TIMINGS,
  HIGHLIGHT_KEYS,
  HIGHLIGHT_STYLES,
  type HighlightKey,
  type HighlightStyle,
  placementStyle,
  TEAM_COLORS,
} from "./fight/constants";
export * from "./layers";
export {
  createProtoNeighborSource,
  type NeighborMap,
  type NeighborSource,
} from "./map/neighbors";
export {
  type ActorPreview,
  type ActorPreviewOptions,
  mountActorPreview,
  PREVIEW_FILL,
  type PreviewApp,
} from "./preview/actorPreview";
export {
  restoreTacticCells,
  TACTIC_BACKGROUND,
  TACTIC_EMPTY_BACKGROUND,
  TACTIC_KEEP_OBJECT2,
  TACTIC_SKIP_OBJECT2,
  TACTIC_TRIGGER_OBJECT2,
  TACTIC_UNWALKABLE_GFX,
  type TacticCellBackup,
  type TacticCells,
  type TacticGfxType,
  tacticBackground,
  tacticCells,
  tacticGfx,
  tacticObject2,
  tacticSkipsCell,
} from "./tactic";
export type {
  ActorAnimEvent,
  ActorLabel,
  ActorLook,
  ActorOptions,
  CellHighlight,
  CreatureResolver,
  CreatureSource,
  CreatureSprite,
  DrawnCellHighlight,
  FollowerLook,
  FxCommand,
  HighlightLayer,
  MountLook,
  ResolvedAccessory,
  WorldActorAnim,
  WorldActorModel,
  WorldCameraState,
  WorldCursor,
  WorldDiff,
  WorldEdge,
  WorldEdgeDir,
  WorldEvent,
  WorldEventName,
  WorldFightModel,
  WorldFx,
  WorldFxBatch,
  WorldFxLogEntry,
  WorldLayerName,
  WorldMapModel,
  WorldMarker,
  WorldModel,
  WorldOverlaysState,
  WorldTacticState,
  WorldView,
  WorldViewDebug,
  WorldViewOptions,
} from "./types";
export { type VariantLayer, variantIndex } from "./variant";
export {
  createWorldView,
  type SceneStats,
  type WorldViewHooks,
} from "./WorldView";

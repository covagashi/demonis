export const name = "@dc/world";

export {
  type ClientFrame,
  clientFrame,
  fitStage,
  type StageFit,
} from "./camera";
export {
  FX_TIMINGS,
  HIGHLIGHT_KEYS,
  HIGHLIGHT_STYLES,
  type HighlightKey,
  type HighlightStyle,
  TEAM_COLORS,
} from "./fight/constants";
export * from "./layers";
export {
  type ActorPreview,
  type ActorPreviewOptions,
  mountActorPreview,
  PREVIEW_FILL,
  type PreviewApp,
} from "./preview/actorPreview";
export type {
  ActorAnimEvent,
  ActorLabel,
  ActorLook,
  ActorOptions,
  CellHighlight,
  CreatureResolver,
  CreatureSource,
  CreatureSprite,
  FollowerLook,
  FxCommand,
  HighlightLayer,
  MountLook,
  ResolvedAccessory,
  WorldActorAnim,
  WorldActorModel,
  WorldCursor,
  WorldDiff,
  WorldEvent,
  WorldEventName,
  WorldFightModel,
  WorldFx,
  WorldFxBatch,
  WorldLayerName,
  WorldMapModel,
  WorldModel,
  WorldView,
  WorldViewOptions,
} from "./types";
export { type VariantLayer, variantIndex } from "./variant";
export {
  createWorldView,
  type SceneStats,
  type WorldViewHooks,
} from "./WorldView";

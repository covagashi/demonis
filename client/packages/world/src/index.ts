export const name = "@dc/world";

export {
  type ClientFrame,
  clientFrame,
  fitStage,
  type StageFit,
} from "./camera";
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
  FollowerLook,
  MountLook,
  ResolvedAccessory,
  WorldActorAnim,
  WorldActorModel,
  WorldDiff,
  WorldEvent,
  WorldEventName,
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

export const name = "@dc/world";

export {
  type ClientFrame,
  clientFrame,
  fitStage,
  type StageFit,
} from "./camera";
export * from "./layers";
export type {
  ActorAnimEvent,
  ActorLabel,
  ActorLook,
  ActorOptions,
  FollowerLook,
  MountLook,
  ResolvedAccessory,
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

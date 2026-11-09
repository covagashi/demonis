/**
 * Panel Héroes (sprint 19, T8 y T9; ampliación de C8). Componentes presentacionales: reciben el
 * `HeroesSnapshot`, las tarjetas de `selectHeroCard`, las preferencias y callbacks; el pegamento
 * con el gestor vive en `apps/web` (`HeroesHost`, T7).
 */

export type {
  AccountDialogProps,
  AccountInitial,
  AccountServer,
  AccountSubmit,
} from "./AccountDialog";
export { AccountDialog } from "./AccountDialog";
export type {
  CompositionsSectionProps,
  HeroesFlashImportFlow,
  HeroesFlashImportReportEntry,
} from "./CompositionsSection";
export { CompositionsSection } from "./CompositionsSection";
export type { ConnectionsSectionProps } from "./ConnectionsSection";
export { ConnectionsSection } from "./ConnectionsSection";
export {
  DEMO_HERO_CARDS,
  DEMO_HEROES_DISABLED,
  DEMO_HEROES_PREFERENCES,
  DEMO_HEROES_ROSTER,
  DEMO_HEROES_SNAPSHOT,
} from "./demoData";
export {
  DEMO_INVENTORY_HEROES,
  DEMO_INVENTORY_PROGRESS,
} from "./demoInventories";
export {
  DEMO_FOLLOW_SNAPSHOT,
  DEMO_PLAN,
  DEMO_PLANNER_IDLE,
  DEMO_PLANNER_READY,
  DEMO_PLANNER_RESULTS,
  DEMO_PLANNER_RUNNING,
  DEMO_TEAM_PREFERENCES,
  DEMO_TEAM_SNAPSHOT,
  DEMO_TURN_QUEUE_SNAPSHOT,
} from "./demoTeam";
export type { FollowSectionProps, FormationSlot } from "./FollowSection";
export { FORMATIONS, FollowSection, formationPreview } from "./FollowSection";
export type {
  HeroCardFollow,
  HeroCardMode,
  HeroCardProps,
  HeroPanelId,
} from "./HeroCard";
export { HeroCard, heroCardMode, portraitModifierPressed } from "./HeroCard";
export type { HeroesPanelProps, HeroesTab } from "./HeroesPanel";
export { HeroesPanel } from "./HeroesPanel";
export type {
  InventoriesTabHero,
  InventoriesTabItem,
  InventoriesTabProps,
} from "./InventoriesTab";
export { InventoriesTab, itemMarker } from "./InventoriesTab";
export {
  heroRef,
  isFollowMember,
  isPlannedMaster,
  isSelectedForActions,
  withFollowMember,
  withSelected,
  withToggledMaster,
} from "./preferences";
export type { ReadySectionProps, TeamPlanControls } from "./ReadySection";
export { PlanDialog, ReadySection, usePlanDialog } from "./ReadySection";
export type { ShortcutsTabProps } from "./ShortcutsTab";
export { ShortcutsTab } from "./ShortcutsTab";
export type { TurnQueueStripProps } from "./TurnQueueStrip";
export { TurnQueueStrip, turnQueueOrder } from "./TurnQueueStrip";

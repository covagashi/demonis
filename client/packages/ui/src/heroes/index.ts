/**
 * Panel Héroes (sprint 19, T8 y T9; ampliación de C8). Componentes presentacionales: reciben el
 * `HeroesSnapshot`, las tarjetas de `selectHeroCard`, las preferencias y callbacks; el pegamento
 * con el gestor vive en `apps/desktop` (`HeroesHost`, T7).
 */

export type {
  AccountDialogProps,
  AccountInitial,
  AccountServer,
  AccountSubmit,
} from "./AccountDialog";
export { AccountDialog } from "./AccountDialog";
export type { CompositionsSectionProps } from "./CompositionsSection";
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
export type { HeroCardMode, HeroCardProps } from "./HeroCard";
export { HeroCard, heroCardMode, portraitModifierPressed } from "./HeroCard";
export type { HeroesPanelProps, HeroesTab } from "./HeroesPanel";
export { HeroesPanel } from "./HeroesPanel";
export {
  heroRef,
  isPlannedMaster,
  isSelectedForActions,
  withSelected,
  withToggledMaster,
} from "./preferences";
export type { ShortcutsTabProps } from "./ShortcutsTab";
export { ShortcutsTab } from "./ShortcutsTab";

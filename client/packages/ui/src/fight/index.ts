/**
 * UI de pelea (sprint 18, ampliación de C8; `docs/fight-ui.md`). Componentes presentacionales con
 * `sessionId` explícito (`data-session`): reciben datos ya seleccionados y devuelven intenciones
 * por callbacks; el pegamento con la sesión vive en `apps/web`. Cada componente tiene su
 * carpeta y su dueño (T5 o T6): este índice no se toca salvo para exportar algo nuevo.
 */

export type { DuelDialogProps } from "./DuelDialog";
export { DuelDialog } from "./DuelDialog";
export type { FightIconName, FightSquareButtonProps } from "./FightActions";
export { FightActionRow, FightIcon, FightSquareButton } from "./FightActions";
export type { FighterInfoWindowProps } from "./FighterInfoWindow";
export { FighterInfoWindow } from "./FighterInfoWindow";
export type {
  FighterEffectChip,
  FighterTooltipData,
  FighterTooltipProps,
} from "./FighterTooltip";
export { FighterTooltip } from "./FighterTooltip";
export type { FightHudProps } from "./FightHud";
export { FightHud } from "./FightHud";
export type { FightResultCompactProps } from "./FightResultCompact";
export { FightResultCompact } from "./FightResultCompact";
export type { FightResultWindowProps } from "./FightResultWindow";
export { FightResultWindow } from "./FightResultWindow";
export type { FightStatusProps } from "./FightStatus";
export { FightStatus } from "./FightStatus";
export type { FightChallengeInfo, PlacementBarProps } from "./PlacementBar";
export { PlacementBar } from "./PlacementBar";
export type { TurnButtonProps } from "./TurnButton";
export { TurnButton } from "./TurnButton";
export type { TurnControlsProps } from "./TurnControls";
export { TurnControls } from "./TurnControls";
export type { TurnIllustrationProps } from "./TurnIllustration";
export { TURN_ILLUSTRATION_MS, TurnIllustration } from "./TurnIllustration";
export type { TurnTimelineProps } from "./TurnTimeline";
export { TurnTimeline } from "./TurnTimeline";

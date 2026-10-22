import type { ReactElement } from "react";

/** Chip de un efecto activo (buff o debuff) con los turnos que quedan. */
export interface FighterEffectChip {
  label: string;
  turns: number;
  /** Bonus (verde) o malus (rojo). */
  positive: boolean;
  icon?: string | null;
}

/** Lo que enseña la ficha de un luchador; lo arma la app desde el estado (inmediato). */
export interface FighterTooltipData {
  name: string;
  level: number;
  hp: number | null;
  hpMax: number | null;
  ap: number | null;
  mp: number | null;
  /** Neutra, tierra, fuego, agua y aire del `GM` de pelea (positivas en rojo, negativas en verde). */
  resists: readonly number[];
  /** Estados activos por nombre (lang `states`). */
  states: readonly string[];
  effects: readonly FighterEffectChip[];
}

export interface FighterTooltipProps {
  sessionId: string;
  data: FighterTooltipData;
  /** Px CSS relativos al lienzo del mundo (`WorldEvent.screen` del `actorHover`). */
  screen: { x: number; y: number };
}

/** Ficha flotante de un luchador (sprint 18, T5). Stub de T1. */
export function FighterTooltip({
  sessionId,
}: FighterTooltipProps): ReactElement {
  return <div data-session={sessionId} data-fight="fighter-tooltip" />;
}

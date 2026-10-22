import type { PlacementView } from "@dc/game-core";
import type { ReactElement } from "react";

/** Datos de un reto para su tarjeta y su tooltip (lang `challenges`, lo resuelve la app). */
export interface FightChallengeInfo {
  name: string;
  objective: string;
  /** URL del icono; si falta, iniciales del nombre. */
  icon?: string | null;
}

export interface PlacementBarProps {
  sessionId: string;
  /** `selectPlacementView(state)`. */
  view: PlacementView;
  /** Duelo: sin cuenta atrás. */
  duel: boolean;
  /** Espectador: solo el reloj (estado deshabilitado). */
  spectator: boolean;
  /** El jugado ya está listo: el botón pasa a «No listo». */
  ready: boolean;
  /** Listo y faltan otros: «Esperando a los demás…». */
  waiting: boolean;
  /** Reloj de la sesión para la cuenta atrás; por defecto `Date.now`. */
  now?: () => number;
  challengeInfo?: (type: number) => FightChallengeInfo | undefined;
  /** `fightReady` con el nuevo valor. */
  onReady: (ready: boolean) => void;
  /** Tras confirmar el `Dialog` «¿Abandonar el combate?»: `leaveFight`. */
  onLeave: () => void;
}

/**
 * Barra de colocación (sprint 18, T5; `docs/fight-ui.md` §2 y maqueta v10). Stub de T1: solo el
 * contenedor con su `data-session`.
 */
export function PlacementBar({ sessionId }: PlacementBarProps): ReactElement {
  return <div data-session={sessionId} data-fight="placement-bar" />;
}

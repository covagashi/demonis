import type { ReactElement } from "react";

export interface TurnControlsProps {
  sessionId: string;
  /** `selectIsMyTurn(state)`. */
  myTurn: boolean;
  /** `passTurn` en cola (`PendingFightState.passQueued`): «Pasando…» y deshabilitado. */
  passing: boolean;
  turnStartedAt: number | null;
  turnDurationMs: number | null;
  /** Reloj de la sesión; por defecto `Date.now`. */
  now?: () => number;
  /** Icono del arma equipada; `null` = puño. */
  weaponIcon?: string | null;
  /** El modo de interacción es `weapon`. */
  weaponActive: boolean;
  onPassTurn: () => void;
  /** Entra en modo `weapon` (o vuelve a `move` si ya lo estaba). */
  onWeapon: () => void;
}

/** «Pasar turno», reloj del turno y botón «Arma» (sprint 18, T5). Stub de T1. */
export function TurnControls({ sessionId }: TurnControlsProps): ReactElement {
  return <div data-session={sessionId} data-fight="turn-controls" />;
}

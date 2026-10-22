import type { TimelineRow } from "@dc/game-core";
import type { ReactElement } from "react";

export interface TurnTimelineProps {
  sessionId: string;
  /** `selectTimeline(state, lang)`; vacía = oculta (antes de `GTL`). */
  rows: readonly TimelineRow[];
  /** `FightState.turn.startedAt` y `durationMs` para el anillo del actual; `null` sin turno. */
  turnStartedAt: number | null;
  turnDurationMs: number | null;
  /** Reloj de la sesión; por defecto `Date.now`. */
  now?: () => number;
  /** Contadores de bonus (verde) y malus (rojo) por luchador (maqueta v10). */
  buffCounts?: ReadonlyMap<number, { bonus: number; malus: number }>;
  /** URL del retrato (artwork de clase o de monstruo); `null` = iniciales sobre el color de equipo. */
  portrait?: (row: TimelineRow) => string | null;
  /** Clic en un elemento: la app centra la cámara en ese luchador. */
  onSelect?: (id: number) => void;
}

/** Línea de turnos (sprint 18, T5; maqueta v10). Stub de T1. */
export function TurnTimeline({ sessionId }: TurnTimelineProps): ReactElement {
  return <div data-session={sessionId} data-fight="turn-timeline" />;
}

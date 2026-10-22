import type { FightPhase } from "@dc/game-core";
import type { ReactElement } from "react";

import type { PlacementBarProps } from "../PlacementBar";
import type { TurnTimelineProps } from "../TurnTimeline";

export interface FightHudProps {
  sessionId: string;
  phase: FightPhase;
  /** Props de `PlacementBar` sin `sessionId` (lo pone `FightHud`); `null` fuera de la colocación. */
  placement: Omit<PlacementBarProps, "sessionId"> | null;
  /** Props de `TurnTimeline` sin `sessionId`; `null` en la colocación. */
  timeline: Omit<TurnTimelineProps, "sessionId"> | null;
  /** Texto central («¡Que empiece el combate!», «Te toca»); `null` = ninguno. No bloquea clics. */
  centerText: string | null;
}

/**
 * Capa de UI de pelea sobre el mundo (sprint 18, T5): colocación, línea de turnos y texto central.
 * Se remonta con `key = sessionId` al cambiar de héroe (V2). Stub de T1.
 */
export function FightHud({ sessionId }: FightHudProps): ReactElement {
  return <div data-session={sessionId} data-fight="hud" />;
}

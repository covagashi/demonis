import type { FightPhase } from "@dc/game-core";
import type { ReactElement, ReactNode } from "react";

import { FightActionRow } from "../FightActions";
import { LeaveButton } from "../FightClock";
import { FighterTooltip, type FighterTooltipProps } from "../FighterTooltip";
import { PlacementBar, type PlacementBarProps } from "../PlacementBar";
import { TurnControls, type TurnControlsProps } from "../TurnControls";
import { TurnTimeline, type TurnTimelineProps } from "../TurnTimeline";
import styles from "./FightHud.module.css";

export interface FightHudProps {
  sessionId: string;
  phase: FightPhase;
  /** Props de `PlacementBar` sin `sessionId` (lo pone `FightHud`); `null` fuera de la colocación. */
  placement: Omit<PlacementBarProps, "sessionId" | "extra"> | null;
  /** Props de `TurnTimeline` sin `sessionId`; `null` = sin línea (antes de conocer a los luchadores). */
  timeline: Omit<TurnTimelineProps, "sessionId"> | null;
  /** Texto central («¡Que empiece el combate!», «¡Te toca!»); `null` = ninguno. No bloquea clics. */
  centerText: string | null;
  /** Aspecto del texto central: naranja si va contigo, madera si no. */
  centerTone?: "mine" | "neutral";
  /** Props de `TurnControls` sin `sessionId`; `null` o ausente fuera de la pelea activa. */
  controls?: Omit<TurnControlsProps, "sessionId"> | null;
  /** Botones cuadrados de la app (modo táctico, rejilla...), al final de la fila de acciones. */
  options?: ReactNode;
  /** «Abandonar» en la pelea activa (en la colocación la pone `PlacementBar`). */
  onLeave?: () => void;
  /** Ficha del luchador bajo el ratón; `null` o ausente = ninguna. */
  tooltip?: Omit<FighterTooltipProps, "sessionId"> | null;
}

/**
 * Capa de UI de pelea sobre el mundo (sprint 54, T7; maqueta v16b «Combate», sustituye a la v10):
 * línea de turnos centrada arriba con «Ronda N» o «Colocación», «¡Te toca!» en una pastilla debajo,
 * abajo a la izquierda «Abandonar» y los botones cuadrados, abajo a la derecha el botón de turno
 * («Pasar turno», «Esperando» o «Listo») y la ficha del luchador a la izquierda de la columna de
 * botones. Los retos y los efectos del jugado van en la columna de estado (`FightStatus`). Solo sus
 * piezas reciben el ratón: el resto deja pasar los clics al mundo. Se remonta con
 * `key = sessionId` al cambiar de héroe (V2).
 */
export function FightHud({
  sessionId,
  phase,
  placement,
  timeline,
  centerText,
  centerTone = "mine",
  controls = null,
  options,
  onLeave,
  tooltip = null,
}: FightHudProps): ReactElement {
  const showLeave = phase === "active" && onLeave !== undefined;
  return (
    <div
      className={styles.hud}
      data-session={sessionId}
      data-fight="hud"
      data-phase={phase}
    >
      {timeline !== null && (
        <div className={styles.top}>
          <TurnTimeline sessionId={sessionId} {...timeline} />
        </div>
      )}
      {centerText !== null && (
        <div className={styles.center} role="status">
          <span className={styles.centerPill} data-tone={centerTone}>
            {centerText}
          </span>
        </div>
      )}
      {placement !== null ? (
        <PlacementBar
          sessionId={sessionId}
          {...placement}
          {...(options === undefined ? {} : { extra: options })}
        />
      ) : (
        (options !== undefined || showLeave) && (
          <FightActionRow>
            {showLeave && <LeaveButton onLeave={onLeave} />}
            {options}
          </FightActionRow>
        )
      )}
      {controls !== null && (
        <TurnControls sessionId={sessionId} {...controls} />
      )}
      {tooltip !== null && (
        <FighterTooltip sessionId={sessionId} {...tooltip} />
      )}
    </div>
  );
}

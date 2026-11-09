import type { FightPhase } from "@dc/game-core";
import type { ReactElement, ReactNode } from "react";

import { Tooltip } from "../../components/Tooltip";
import { HudTip } from "../../hud/HudTip";
import { t } from "../../i18n";
import { LeaveButton } from "../FightClock";
import {
  type FighterEffectChip,
  FighterTooltip,
  type FighterTooltipProps,
} from "../FighterTooltip";
import {
  ChallengeList,
  PlacementBar,
  type PlacementBarProps,
} from "../PlacementBar";
import { TurnControls, type TurnControlsProps } from "../TurnControls";
import { TurnTimeline, type TurnTimelineProps } from "../TurnTimeline";
import styles from "./FightHud.module.css";

export interface FightHudProps {
  sessionId: string;
  phase: FightPhase;
  /** Props de `PlacementBar` sin `sessionId` (lo pone `FightHud`); `null` fuera de la colocación. */
  placement: Omit<PlacementBarProps, "sessionId"> | null;
  /** Props de `TurnTimeline` sin `sessionId`; `null` en la colocación. */
  timeline: Omit<TurnTimelineProps, "sessionId"> | null;
  /** Texto central («¡Que empiece el combate!», «Te toca»); `null` = ninguno. No bloquea clics. */
  centerText: string | null;
  /** Aspecto del texto central: naranja si va contigo (maqueta `.cb-banner.mine`), madera si no. */
  centerTone?: "mine" | "neutral";
  /** Props de `TurnControls` sin `sessionId`; `null` o ausente fuera de la pelea activa. */
  controls?: Omit<TurnControlsProps, "sessionId"> | null;
  /** Botón de opciones de pelea (T6), a la izquierda de la bandera «Abandonar». */
  options?: ReactNode;
  /** Efectos activos del jugado (franja sobre las opciones, maqueta v10 `.cb-mine`). */
  effects?: readonly FighterEffectChip[];
  /** Bandera «Abandonar» en la pelea activa (en la colocación la pone `PlacementBar`). */
  onLeave?: () => void;
  /** Ficha del luchador bajo el ratón; `null` o ausente = ninguna. */
  tooltip?: Omit<FighterTooltipProps, "sessionId"> | null;
  /** Retos durante el turno (sprint 47, H70); en la colocación los pinta `PlacementBar`. */
  challenges?: Parameters<typeof ChallengeList>[0];
}

/**
 * Capa de UI de pelea sobre el mundo (sprint 18, T5; maqueta v10): línea de turnos arriba a la
 * derecha, texto central, y abajo a la derecha los efectos del jugado, las opciones de combate y la
 * colocación o los controles del turno. Solo sus piezas reciben el ratón: el resto deja pasar los
 * clics al mundo. Se remonta con `key = sessionId` al cambiar de héroe (V2).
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
  effects = [],
  onLeave,
  tooltip = null,
  challenges,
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
      {phase === "active" && challenges !== undefined && (
        <div className={styles.challenges} data-fight="challenges">
          <ChallengeList {...challenges} />
        </div>
      )}
      {centerText !== null && (
        <div className={styles.center} data-tone={centerTone} role="status">
          {centerText}
        </div>
      )}
      <div className={styles.corner}>
        {effects.length > 0 && (
          <ul className={styles.effects} aria-label={t("fight.effects")}>
            {effects.map((effect, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: los efectos no tienen id y su orden es el de `GIE`
              <li key={i}>
                <Tooltip
                  content={
                    <HudTip
                      title={effect.label}
                      detail={
                        effect.turns <= 1
                          ? t("fight.effect.lastTurn")
                          : t("fight.effect.left", { turns: effect.turns })
                      }
                    />
                  }
                >
                  <span
                    className={styles.effect}
                    data-positive={effect.positive || undefined}
                  >
                    {effect.icon == null ? (
                      <i className={styles.effectArrow}>
                        {effect.positive ? "▲" : "▼"}
                      </i>
                    ) : (
                      <img
                        className={styles.effectIcon}
                        src={effect.icon}
                        alt=""
                      />
                    )}
                    <b className={styles.effectTurns}>{effect.turns}</b>
                  </span>
                </Tooltip>
              </li>
            ))}
          </ul>
        )}
        {(options !== undefined || showLeave) && (
          <div className={styles.flags}>
            {options}
            {showLeave && <LeaveButton onLeave={onLeave} />}
          </div>
        )}
        {placement !== null && (
          <PlacementBar sessionId={sessionId} {...placement} />
        )}
        {controls !== null && (
          <TurnControls sessionId={sessionId} {...controls} />
        )}
      </div>
      {tooltip !== null && (
        <FighterTooltip sessionId={sessionId} {...tooltip} />
      )}
    </div>
  );
}

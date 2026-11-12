import type { PlacementView } from "@dc/game-core";
import type { ReactElement } from "react";

import { Tooltip } from "../../components/Tooltip";
import { HudTip } from "../../hud/HudTip";
import { t } from "../../i18n";
import type { FighterEffectChip } from "../FighterTooltip";
import { ChallengeList, type FightChallengeInfo } from "../PlacementBar";
import styles from "./FightStatus.module.css";

export interface FightStatusProps {
  /** Retos de la pelea (`Gd`), en la colocación y en el turno (sprint 47, H70). */
  challenges: PlacementView["challenges"];
  challengeInfo?: (type: number) => FightChallengeInfo | undefined;
  /** «Ver el objetivo del reto» (`Gdi`, sprint 50 H43). */
  onShowTarget?: (type: number) => void;
  /** Efectos activos del jugado (`GIE`), con los turnos que quedan. */
  effects: readonly FighterEffectChip[];
}

/**
 * Estado de la pelea en la columna bajo el retrato (sprint 54, T7; maqueta v16b `.cards`): los retos
 * como chips («Reto: Focus» con el bonus en naranja; un clic abre su ficha) y los efectos activos del
 * jugado. Va dentro de `StatusColumn` (hueco `fight`), así no se pisa con las bonificaciones.
 */
export function FightStatus({
  challenges,
  challengeInfo,
  onShowTarget,
  effects,
}: FightStatusProps): ReactElement | null {
  if (challenges.length === 0 && effects.length === 0) return null;
  return (
    <div className={styles.status} data-fight="status">
      {challenges.length > 0 && (
        <div data-fight="challenges">
          <ChallengeList
            challenges={challenges}
            challengeInfo={challengeInfo}
            onShowTarget={onShowTarget}
            variant="chip"
          />
        </div>
      )}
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
    </div>
  );
}

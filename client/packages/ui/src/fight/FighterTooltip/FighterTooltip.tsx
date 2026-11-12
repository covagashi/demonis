import type { ReactElement } from "react";

import { gaugeRatio } from "../../components/Gauge";
import { t } from "../../i18n";
import styles from "./FighterTooltip.module.css";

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
  /** Esquiva de PA y de PM (`GM` de pelea, sprint 47 H71). */
  dodge?: { ap: number; mp: number };
  /** Estados activos por nombre (lang `states`). */
  states: readonly string[];
  effects: readonly FighterEffectChip[];
  /** Equipo del luchador (color de la barra de vida); sin él, el del jugado. */
  team?: 0 | 1;
  /** Del equipo del jugado («tu equipo») o rival («enemigo»); sin él no se dice. */
  ally?: boolean;
}

export interface FighterTooltipProps {
  sessionId: string;
  data: FighterTooltipData;
}

const ELEMENTS = ["neutral", "earth", "fire", "water", "air"] as const;

function sign(value: number): "positive" | "negative" | "zero" {
  return value > 0 ? "positive" : value < 0 ? "negative" : "zero";
}

/**
 * Ficha de un luchador al pasar el ratón por él o por su retrato de la línea de turnos (sprint 54,
 * T7; maqueta v16b `.fcard`): tarjeta clara fija a la izquierda de la columna de botones (`right 76,
 * top 76`) con el nombre, el nivel y el equipo, la barra de vida del color de su lado con los PV,
 * PA y PM en pastillas, las esquivas, las 5 resistencias (positivas en rojo y negativas en verde,
 * D §3.18, como Demonis), los estados por nombre y los chips de efectos. No captura el ratón.
 */
export function FighterTooltip({
  sessionId,
  data,
}: FighterTooltipProps): ReactElement {
  const hpKnown = data.hp !== null && data.hpMax !== null;
  return (
    <div
      className={styles.card}
      data-session={sessionId}
      data-fight="fighter-tooltip"
      data-team={data.team}
      data-side={
        data.ally === undefined ? undefined : data.ally ? "own" : "rival"
      }
      role="tooltip"
    >
      <b className={styles.name}>{data.name}</b>
      <span className={styles.level}>
        {t("fight.tooltip.level", { level: data.level })}
        {data.ally === undefined
          ? null
          : ` · ${t(data.ally ? "fight.tooltip.ally" : "fight.tooltip.enemy")}`}
      </span>
      <div className={styles.life}>
        <div className={styles.bar}>
          <i
            className={styles.barFill}
            style={{
              width: `${hpKnown ? gaugeRatio(data.hp ?? 0, data.hpMax ?? 0) * 100 : 0}%`,
            }}
          />
        </div>
        <span className={styles.hp} data-stat="hp">
          {hpKnown
            ? t("fight.tooltip.hp", {
                hp: data.hp ?? 0,
                hpMax: data.hpMax ?? 0,
              })
            : t("fight.tooltip.hpUnknown")}
        </span>
      </div>
      {(data.ap !== null || data.mp !== null || data.dodge !== undefined) && (
        <div className={styles.kv}>
          {data.ap !== null && (
            <b className={styles.pill} data-stat="ap">
              {t("fight.tooltip.ap", { ap: data.ap })}
            </b>
          )}
          {data.mp !== null && (
            <b className={styles.pill} data-stat="mp">
              {t("fight.tooltip.mp", { mp: data.mp })}
            </b>
          )}
          {data.dodge !== undefined && (
            <span className={styles.dodge} data-stat="dodge">
              {t("fight.tooltip.dodge", {
                ap: data.dodge.ap,
                mp: data.dodge.mp,
              })}
            </span>
          )}
        </div>
      )}
      {data.resists.length > 0 && (
        <ul className={styles.resists} aria-label={t("fight.tooltip.resists")}>
          {ELEMENTS.map((element, i) => {
            const value = data.resists[i] ?? 0;
            const name = t(`fight.element.${element}`);
            return (
              <li
                key={element}
                className={styles.resist}
                data-element={element}
                data-sign={sign(value)}
                data-name={name}
                title={t("fight.tooltip.resist", { name, value })}
              >
                {value} %
              </li>
            );
          })}
        </ul>
      )}
      {data.states.length > 0 && (
        <p className={styles.states} title={t("fight.tooltip.states")}>
          {data.states.join(", ")}
        </p>
      )}
      {data.effects.length > 0 && (
        <div className={styles.effects}>
          {data.effects.map((effect, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: los efectos no tienen id y su orden es el de `GIE`
              key={i}
              className={styles.effect}
              data-positive={effect.positive || undefined}
            >
              {effect.label} ·{" "}
              {t("fight.effect.turns", { turns: effect.turns })}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

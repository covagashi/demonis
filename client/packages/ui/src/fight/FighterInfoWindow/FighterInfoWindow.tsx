import type { EffectTurns, FighterInfo } from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { gaugeRatio } from "../../components/Gauge";
import { Window } from "../../components/Window";
import { t } from "../../i18n";
import styles from "./FighterInfoWindow.module.css";

export interface FighterInfoWindowProps {
  sessionId: string;
  /** `selectFighterInfo(state, lang, id)`. */
  info: FighterInfo;
  /** Ilustración del luchador (retrato de la línea de turnos); `null` = iniciales. */
  portrait: string | null;
  /** Lado del luchador respecto al jugado (color de la barra); sin él, por equipo. */
  side?: "own" | "rival";
  /** Icono de un efecto por característica (`icons/effects/<c>.svg`). */
  effectIcon?: (characteristic: number) => string | null;
  /** Icono de un estado (`icons/states/<id>.svg`). */
  stateIcon?: (stateId: number) => string | null;
  onClose: () => void;
}

const ELEMENTS = ["neutral", "earth", "fire", "water", "air"] as const;

function turnsText(turns: EffectTurns): string {
  switch (turns.kind) {
    case "turns":
      return t("fight.info.turns", { turns: turns.turns });
    case "last":
      return t("fight.info.lastTurn");
    case "infinite":
      return t("fight.info.infinite");
    case "none":
      return "";
  }
}

function sign(value: number): "positive" | "negative" | "zero" {
  return value > 0 ? "positive" : value < 0 ? "negative" : "zero";
}

function Icon({ url }: { url: string | null | undefined }): ReactElement {
  const [failed, setFailed] = useState<string | null>(null);
  if (url == null || failed === url) return <span className={styles.noIcon} />;
  return (
    <img
      className={styles.icon}
      src={url}
      alt=""
      draggable={false}
      onError={() => setFailed(url)}
    />
  );
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((w) => w !== "")
    .slice(0, 2)
    .map((w) => Array.from(w)[0] ?? "")
    .join("")
    .toUpperCase();
}

/**
 * Ficha del luchador (sprint 50, H42): la abre la línea de turnos como `PlayerInfos` del Flash
 * (título «Efectos de <nombre> (Nv. <n>)» y la lista de efectos con su hechizo y los turnos que
 * quedan) con la cabecera de `BannerSpriteInfos`: ilustración, nivel, PV, PA y PM, y el conmutador
 * «Estados» que alterna resistencias y esquivas con los estados activos.
 */
export function FighterInfoWindow({
  sessionId,
  info,
  portrait,
  side,
  effectIcon,
  stateIcon,
  onClose,
}: FighterInfoWindowProps): ReactElement {
  const [view, setView] = useState<"resists" | "states">("resists");
  const [failed, setFailed] = useState<string | null>(null);
  const hpKnown = info.hp !== null && info.hpMax !== null;
  return (
    <Window
      id="fighter-info"
      title={t("fight.info.title", { name: info.name, level: info.level })}
      width={360}
      onClose={onClose}
    >
      <div
        className={styles.body}
        data-session={sessionId}
        data-fight="fighter-info"
        data-fighter={info.id}
        data-team={info.team}
        data-side={side}
      >
        <div className={styles.head}>
          <span className={styles.portrait}>
            {portrait === null || failed === portrait ? (
              <span className={styles.initials}>{initials(info.name)}</span>
            ) : (
              <img
                src={portrait}
                alt=""
                draggable={false}
                onError={() => setFailed(portrait)}
              />
            )}
          </span>
          <div className={styles.headText}>
            <b className={styles.name}>{info.name}</b>
            <span className={styles.level}>
              {t("fight.tooltip.level", { level: info.level })}
            </span>
            <div className={styles.bar}>
              <i
                className={styles.barFill}
                style={{
                  width: `${hpKnown ? gaugeRatio(info.hp ?? 0, info.hpMax ?? 0) * 100 : 0}%`,
                }}
              />
            </div>
            <div className={styles.kv}>
              <span data-stat="hp">
                {hpKnown
                  ? t("fight.tooltip.hp", {
                      hp: info.hp ?? 0,
                      hpMax: info.hpMax ?? 0,
                    })
                  : t("fight.tooltip.hpUnknown")}
              </span>
              {info.ap !== null && (
                <span data-stat="ap">
                  {t("fight.tooltip.ap", { ap: Math.max(0, info.ap) })}
                </span>
              )}
              {info.mp !== null && (
                <span data-stat="mp">
                  {t("fight.tooltip.mp", { mp: Math.max(0, info.mp) })}
                </span>
              )}
            </div>
          </div>
        </div>
        <fieldset className={styles.switch} aria-label={t("fight.info.view")}>
          <button
            type="button"
            aria-pressed={view === "resists"}
            onClick={() => setView("resists")}
          >
            {t("fight.info.resists")}
          </button>
          <button
            type="button"
            data-fight="states-toggle"
            aria-pressed={view === "states"}
            onClick={() => setView("states")}
          >
            {t("fight.info.states", { count: info.states.length })}
          </button>
        </fieldset>
        {view === "resists" ? (
          info.resists.length === 0 ? (
            <p className={styles.empty}>{t("fight.info.resistsUnknown")}</p>
          ) : (
            <ul className={styles.resists} data-view="resists">
              {ELEMENTS.map((element, i) => {
                const value = info.resists[i] ?? 0;
                return (
                  <li
                    key={element}
                    className={styles.resist}
                    data-element={element}
                    data-sign={sign(value)}
                  >
                    <i className={styles.dot} data-tone={element} />
                    <span>{t(`fight.element.${element}`)}</span>
                    <b>{value} %</b>
                  </li>
                );
              })}
              {info.dodge !== null && (
                <>
                  <li className={styles.resist} data-stat="dodgeAp">
                    <span>{t("fight.info.dodgeAp")}</span>
                    <b>{info.dodge.ap} %</b>
                  </li>
                  <li className={styles.resist} data-stat="dodgeMp">
                    <span>{t("fight.info.dodgeMp")}</span>
                    <b>{info.dodge.mp} %</b>
                  </li>
                </>
              )}
            </ul>
          )
        ) : info.states.length === 0 ? (
          <p className={styles.empty}>{t("fight.info.noStates")}</p>
        ) : (
          <ul className={styles.states} data-view="states">
            {info.states.map((s) => (
              <li key={s.id} data-state={s.id} title={s.name}>
                <Icon url={stateIcon?.(s.id)} />
                <span>{s.name}</span>
              </li>
            ))}
          </ul>
        )}
        <h4 className={styles.section}>{t("fight.info.effects")}</h4>
        {info.effects.length === 0 ? (
          <p className={styles.empty}>{t("fight.info.noEffects")}</p>
        ) : (
          <ul className={styles.effects} aria-label={t("fight.info.effects")}>
            {info.effects.map((e, i) => (
              <li
                // biome-ignore lint/suspicious/noArrayIndexKey: los efectos no tienen id y su orden es el de `GIE`
                key={i}
                className={styles.effect}
                data-operator={e.operator || undefined}
              >
                <Icon
                  url={
                    e.characteristic === null
                      ? null
                      : effectIcon?.(e.characteristic)
                  }
                />
                <span className={styles.effectText}>{e.text}</span>
                <span className={styles.effectSpell}>{e.spellName}</span>
                <span className={styles.effectTurns}>{turnsText(e.turns)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Window>
  );
}

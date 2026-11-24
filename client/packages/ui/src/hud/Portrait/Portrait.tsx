import type { BannerSheet } from "@dc/game-core";
import { type ReactElement, useId, useState } from "react";

import { gaugeRatio } from "../../components/Gauge";
import { Tooltip } from "../../components/Tooltip";
import { isTouchDevice, useDeviceMode } from "../../device";
import { formatNumber, toRoman } from "../../format";
import { t } from "../../i18n";
import { isTouchPointer, useLongPress } from "../../longPress";
import { CompanionBadge, type CompanionBadgeProps } from "../CompanionBadge";
import { HudTip } from "../HudTip";
import styles from "./Portrait.module.css";

/** Experiencia del retrato: la misma forma que tenía el banner (`selectXpBar` y bloque 0 de `As`). */
export interface PortraitXp {
  current: number;
  max: number;
  /** `progress` de `selectXpBar` en [0, 1]. */
  progress: number;
  /** En modo Prestigio `current` y `max` son la XP del rango y la necesaria (`ZPR|S`). */
  mode?: "level" | "prestige";
  rank?: number | null;
}

export interface PortraitProps {
  /** `selectBannerSheet`; `null` sin personaje: el retrato pinta un anillo vacío. */
  sheet: BannerSheet | null;
  /** `selectDisplayedHp(state, now)`. */
  hp: { current: number; max: number } | null;
  /** `selectApMp(state)`. */
  apMp: { ap: number; mp: number } | null;
  xp: PortraitXp | null;
  fighting: boolean;
  /** PM que costaría el camino bajo el ratón en pelea (sprint 18, T5); `null` = nada. */
  mpCost?: number | null;
  /**
   * Cara del personaje (`artworks/faces/<gfx>.webp`); `null` sin assets. Una ruta con `/portraits/`
   * es el retrato completo de una clase moderna y se recorta por la cabeza (sprint 63, T3).
   */
  faceUrl?: string | null;
  /** Insignia del compañero de Frigost (sprint 29, T7); sin signos no se pinta. */
  companion?: CompanionBadgeProps;
  /** Clic en el retrato: abre la Ficha del personaje. */
  onOpenSheet?: () => void;
}

// Anillo de radio 51 en un viewBox de 112: circunferencia 2 * pi * 51.
const RING_LENGTH = 320.4;

/**
 * Color del aro de experiencia (usuario, 12-nov-2026): de lila (`--c-xp-medal`) a naranja
 * (`--c-accent`) en la primera mitad del nivel y de naranja a dorado (`--c-accent-gold`) en la
 * segunda; en Prestigio, dorado fijo.
 */
function xpRingColor(ratio: number, prestige: boolean): string {
  if (prestige) return "var(--c-accent-gold)";
  if (ratio <= 0.5) {
    const k = Math.round((ratio / 0.5) * 100);
    return `color-mix(in srgb, var(--c-accent) ${k}%, var(--c-xp-medal))`;
  }
  const k = Math.round(((ratio - 0.5) / 0.5) * 100);
  return `color-mix(in srgb, var(--c-accent-gold) ${k}%, var(--c-accent))`;
}

/** Corazón de la medalla de vida (maqueta v16b `.md.hp`). */
const HEART_PATH =
  "M21 36C8 27 1 20 1 11.5 1 5.5 5.6 1 11.2 1c4 0 7.5 2.3 9.8 5.6C23.3 3.3 26.8 1 30.8 1 36.4 1 41 5.5 41 11.5 41 20 34 27 21 36z";

function Bar({
  kind,
  ratio,
}: {
  kind: "hp" | "xp" | "pods" | "energy";
  ratio: number;
}): ReactElement {
  return (
    <span className={styles.bar} aria-hidden="true">
      <i
        className={styles.barFill}
        data-kind={kind}
        style={{ width: `${ratio * 100}%` }}
      />
    </span>
  );
}

/**
 * Retrato del HUD flotante (sprint 54, T2; maqueta v16b): cara redonda con el aro de experiencia
 * (cambia de color según avanza el nivel) y medallas (vida en %, PA, PM, nivel y compañero) y, al
 * pasar el ratón o
 * con el foco, la ficha rápida con barras de vida, experiencia, pods y energía, kamas y la acción
 * del clic. Un clic abre la Ficha del personaje.
 */
export function Portrait({
  sheet,
  hp,
  apMp,
  xp,
  fighting,
  mpCost = null,
  faceUrl = null,
  companion,
  onOpenSheet,
}: PortraitProps): ReactElement {
  const [tipOpen, setTipOpen] = useState(false);
  const tipId = useId();
  const touch = isTouchDevice(useDeviceMode());
  // Sprint 55 (T2): con el dedo, la ficha rápida sale al mantener pulsado (el toque abre la Ficha).
  const hold = useLongPress(setTipOpen);
  const hpValue = hp?.current ?? 0;
  const hpMax = hp?.max ?? 0;
  const hpRatio = gaugeRatio(hpValue, hpMax);
  const hpPercent = Math.round(hpRatio * 100);
  const hpFigure = t("ui.gauge.value", {
    value: formatNumber(hpValue),
    max: formatNumber(hpMax),
  });
  const xpPercent = xp === null ? 0 : Math.round(xp.progress * 100);
  const xpRatio = Math.min(1, Math.max(0, xp?.progress ?? 0));
  const prestigeXp = xp?.mode === "prestige" && xp.rank != null;
  const xpTip =
    xp === null
      ? null
      : prestigeXp
        ? t("hud.xp.prestige", {
            rank: toRoman(xp.rank ?? 0),
            xp: formatNumber(xp.current),
            max: formatNumber(xp.max),
          })
        : sheet === null
          ? t("hud.xp.tooltipNoLevel", {
              xp: formatNumber(xp.current),
              max: formatNumber(xp.max),
              percent: xpPercent,
            })
          : t("hud.xp.tooltip", {
              level: sheet.level,
              xp: formatNumber(xp.current),
              max: formatNumber(xp.max),
              percent: xpPercent,
            });
  const apmpDetail = t(fighting ? "hud.apmp.fight" : "hud.apmp.total");
  return (
    <div
      className={styles.root}
      data-hud="portrait"
      data-state={sheet === null ? "empty" : fighting ? "fight" : "world"}
    >
      <div className={styles.me}>
        <button
          type="button"
          {...hold}
          onPointerEnter={(e) => {
            if (!isTouchPointer(e.pointerType)) setTipOpen(true);
          }}
          onPointerLeave={(e) => {
            if (!isTouchPointer(e.pointerType)) setTipOpen(false);
          }}
          onFocus={() => setTipOpen(true)}
          onBlur={() => setTipOpen(false)}
          className={styles.faceButton}
          aria-label={t("hud.portrait.open")}
          aria-keyshortcuts="C"
          aria-describedby={tipOpen && sheet !== null ? tipId : undefined}
          data-part="face"
          onClick={onOpenSheet}
        >
          <svg
            className={styles.ring}
            viewBox="0 0 112 112"
            focusable="false"
            role="img"
            aria-label={xpTip ?? undefined}
            data-part="xp-bar"
            data-mode={prestigeXp ? "prestige" : "level"}
          >
            <circle cx="56" cy="56" r="51" className={styles.ringBack} />
            <circle
              cx="56"
              cy="56"
              r="51"
              className={styles.ringFill}
              transform="rotate(-90 56 56)"
              strokeWidth="6"
              strokeDasharray={`${RING_LENGTH * xpRatio} ${RING_LENGTH}`}
              style={{ stroke: xpRingColor(xpRatio, prestigeXp) }}
            />
            <circle cx="56" cy="56" r="54.5" className={styles.ringEdge} />
          </svg>
          <span
            className={styles.face}
            data-art={
              faceUrl !== null && faceUrl.includes("/portraits/")
                ? "portrait"
                : undefined
            }
            style={
              faceUrl === null
                ? undefined
                : { backgroundImage: `url(${faceUrl})` }
            }
          />
        </button>

        <Tooltip
          side="bottom"
          content={
            <HudTip
              title={t("hud.heart.label")}
              detail={t("hud.heart.tooltip", {
                value: formatNumber(hpValue),
                max: formatNumber(hpMax),
              })}
            />
          }
        >
          <span
            className={`${styles.medal} ${styles.medalHp}`}
            data-medal="hp"
            {...{
              role: "meter",
              "aria-label": t("hud.heart.label"),
              "aria-valuenow": hpValue,
              "aria-valuemin": 0,
              "aria-valuemax": Math.max(0, hpMax),
              "aria-valuetext": hpFigure,
            }}
          >
            <svg
              className={styles.heart}
              viewBox="0 0 42 38"
              aria-hidden="true"
              focusable="false"
            >
              <path d={HEART_PATH} />
            </svg>
            <span className={styles.medalText}>{hpPercent} %</span>
          </span>
        </Tooltip>
        <Tooltip
          side="right"
          content={<HudTip title={t("hud.ap.title")} detail={apmpDetail} />}
        >
          <span
            className={`${styles.medal} ${styles.medalAp}`}
            data-medal="ap"
            data-fight={fighting || undefined}
            role="status"
            aria-label={t("hud.ap.title")}
          >
            {apMp?.ap ?? 0}
          </span>
        </Tooltip>
        <Tooltip
          side="right"
          content={<HudTip title={t("hud.mp.title")} detail={apmpDetail} />}
        >
          <span
            className={`${styles.medal} ${styles.medalMp}`}
            data-medal="mp"
            data-fight={fighting || undefined}
            role="status"
            aria-label={t("hud.mp.title")}
          >
            {apMp?.mp ?? 0}
            {fighting && mpCost !== null && mpCost > 0 && (
              <span
                className={styles.mpCost}
                data-part="mp-cost"
                title={t("hud.apmp.mpCost", { mp: mpCost })}
              >
                -{mpCost}
              </span>
            )}
          </span>
        </Tooltip>
        {sheet !== null && (
          <span
            className={`${styles.medal} ${styles.medalLevel}`}
            data-medal="level"
          >
            {t("hud.portrait.level", { level: sheet.level })}
          </span>
        )}
        {companion !== undefined && companion.signs.length > 0 && (
          <div className={styles.companionSlot}>
            <CompanionBadge {...companion} />
          </div>
        )}

        {tipOpen && sheet !== null && (
          <div
            id={tipId}
            className={styles.tip}
            role="tooltip"
            data-part="quick-sheet"
          >
            <b className={styles.tipName}>{sheet.name}</b>
            <span className={styles.tipMuted}>
              {t("hud.sheet.classLevel", {
                class: sheet.className,
                level: sheet.level,
              })}
            </span>
            <div className={styles.tipRow}>
              <span>{t("hud.heart.label")}</span>
              <Bar kind="hp" ratio={hpRatio} />
              <span className={styles.tipFigure}>{hpFigure}</span>
            </div>
            {xp !== null && (
              <div className={styles.tipRow}>
                <span>{t("hud.xp.short")}</span>
                <Bar kind="xp" ratio={xp.progress} />
                <span className={styles.tipFigure}>
                  {t("ui.gauge.value", {
                    value: formatNumber(xp.current),
                    max: formatNumber(xp.max),
                  })}
                </span>
              </div>
            )}
            <div className={styles.tipRow} title={t("hud.sheet.podsHint")}>
              <span>{t("hud.sheet.pods")}</span>
              <Bar kind="pods" ratio={gaugeRatio(sheet.pods, sheet.podsMax)} />
              <span className={styles.tipFigure}>
                {t("ui.gauge.value", {
                  value: formatNumber(sheet.pods),
                  max: formatNumber(sheet.podsMax),
                })}
              </span>
            </div>
            <div className={styles.tipRow} title={t("hud.sheet.energyHint")}>
              <span>{t("hud.sheet.energy")}</span>
              <Bar
                kind="energy"
                ratio={gaugeRatio(sheet.energy, sheet.energyMax)}
              />
              <span className={styles.tipFigure}>
                {t("ui.gauge.value", {
                  value: formatNumber(sheet.energy),
                  max: formatNumber(sheet.energyMax),
                })}
              </span>
            </div>
            <div className={styles.tipRow} title={t("hud.sheet.kamasHint")}>
              <span>{t("hud.sheet.kamas")}</span>
              <b className={styles.tipKamas}>{formatNumber(sheet.kamas)}</b>
              <span />
            </div>
            <div className={styles.tipAct}>
              <kbd className={styles.tipKey}>
                {t(touch ? "hud.hint.tap" : "hud.hint.click")}
              </kbd>
              {t("hud.portrait.openHint")}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

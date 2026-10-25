import type { BannerSheet } from "@dc/game-core";
import type { ReactElement, ReactNode } from "react";

import { gaugeRatio } from "../../components/Gauge";
import { Tooltip } from "../../components/Tooltip";
import { formatNumber, toRoman } from "../../format";
import { t } from "../../i18n";
import { CompanionBadge, type CompanionBadgeProps } from "../CompanionBadge";
import {
  FrigostSearchButton,
  type FrigostSearchButtonProps,
} from "../FrigostSearchButton";
import { HeartGauge } from "../HeartGauge";
import { HudTip } from "../HudTip";
import { MenuButtons, type MenuButtonsProps } from "../MenuButtons";
import { Minimap, type MinimapProps } from "../Minimap";
import { PlusMenu, type PlusMenuProps } from "../PlusMenu";
import { QuickBar, type QuickBarProps } from "../QuickBar";
import styles from "./Banner.module.css";

export interface BannerProps {
  /** Sesión a la que pertenece el banner (se refleja en `data-session`; el estado lo selecciona T6). */
  sessionId: string;
  /** `selectBannerSheet`; `null` sin personaje: el banner pinta esqueletos. */
  sheet: BannerSheet | null;
  /** `selectDisplayedHp(state, now)`. */
  hp: { current: number; max: number } | null;
  /** `selectApMp(state)`. */
  apMp: { ap: number; mp: number } | null;
  /**
   * Experiencia del bloque 0 de `As` (para el tooltip) y `progress` de `selectXpBar` en [0, 1].
   * `mode` y `rank` (sprint 28) dicen si la barra es la de nivel o la de Prestigio; ausentes =
   * nivel. En modo Prestigio, `current` y `max` son la XP del rango y la necesaria (`ZPR|S`), la
   * barra va en `--c-accent-gold` y el tooltip dice «Prestigio <romano>: <xp> / <necesaria>».
   */
  xp: {
    current: number;
    max: number;
    progress: number;
    mode?: "level" | "prestige";
    rank?: number | null;
  } | null;
  fighting: boolean;
  /**
   * Sprint 18 (T5): PM que costaría el camino bajo el ratón en pelea; se pinta en naranja junto a
   * la insignia de PM. `null` o ausente = nada.
   */
  mpCost?: number | null;
  minimap: Omit<MinimapProps, "sessionId">;
  menu: MenuButtonsProps;
  /** Sprint 27 (T8): menú «+» a la derecha de los botones de menú; se oculta en pelea. */
  plusMenu?: Omit<PlusMenuProps, "fighting">;
  /** Sprint 29 (T4): botón `.fouiller` sobre el menú «+»; sin la prop no se pinta. */
  frigostSearch?: Omit<FrigostSearchButtonProps, "fighting">;
  quickBar: Omit<QuickBarProps, "sessionId">;
  /** Sprint 29 (T7): insignia del compañero de Frigost junto al nombre; sin signos no se pinta. */
  companion?: CompanionBadgeProps;
}

/** Barra de ficha: etiqueta, barra opcional y cifra, cada fila con su tooltip. */
function SheetRow({
  label,
  hint,
  children,
  bar,
  kind,
  figure,
  gold = false,
}: {
  label: string;
  hint: string;
  children?: ReactNode;
  bar?: number;
  kind?: "pods" | "energy";
  figure: string;
  gold?: boolean;
}): ReactElement {
  return (
    <Tooltip content={<HudTip title={label} detail={hint} />} side="bottom">
      <div className={styles.row}>
        <em className={styles.rowLabel}>{label}</em>
        {bar !== undefined && (
          <span className={styles.bar} data-kind={kind}>
            <i className={styles.barFill} style={{ width: `${bar * 100}%` }} />
          </span>
        )}
        <small className={gold ? styles.gold : styles.figure}>{figure}</small>
        {children}
      </div>
    </Tooltip>
  );
}

function StarIcon(): ReactElement {
  return (
    <svg viewBox="0 0 44 44" className={styles.badgeSvg} aria-hidden="true">
      <path
        className={styles.star}
        d="M22 2l5.6 12.6 13.7 1.4-10.3 9.2 3 13.5L22 31.7 10 38.7l3-13.5L2.7 16l13.7-1.4z"
      />
    </svg>
  );
}

function BootIcon(): ReactElement {
  return (
    <svg viewBox="0 0 44 44" className={styles.badgeSvg} aria-hidden="true">
      <path className={styles.boot} d="M10 4h14v18l12 6c4 2 5 5 5 8v4H6V22z" />
    </svg>
  );
}

/**
 * Banner inferior del HUD (sprint 16, T4): XP, minimapa, corazón, PA y PM, ficha, botones de menú
 * y accesos rápidos. Recibe los datos ya seleccionados (`@dc/game-core`, `selectors/hud`); el
 * pegamento con la sesión activa vive en `apps/desktop` (T6). Estados: normal, sin personaje
 * (esqueletos), en pelea (insignias resaltadas), barra vacía, pendiente y error de assets (los
 * tres últimos, en `QuickBar`).
 */
export function Banner({
  sessionId,
  sheet,
  hp,
  apMp,
  xp,
  fighting,
  mpCost = null,
  minimap,
  menu,
  plusMenu,
  frigostSearch,
  quickBar,
  companion,
}: BannerProps): ReactElement {
  const percent = xp === null ? 0 : Math.round(xp.progress * 100);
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
              percent,
            })
          : t("hud.xp.tooltip", {
              level: sheet.level,
              xp: formatNumber(xp.current),
              max: formatNumber(xp.max),
              percent,
            });
  return (
    <section
      className={styles.banner}
      aria-label={t("hud.banner")}
      data-session={sessionId}
      data-state={sheet === null ? "empty" : fighting ? "fight" : "world"}
    >
      <Tooltip
        disabled={xpTip === null}
        side="top"
        content={<HudTip title={xpTip ?? ""} />}
      >
        <div
          className={styles.xp}
          role="img"
          aria-label={xpTip ?? undefined}
          data-part="xp-bar"
          data-mode={prestigeXp ? "prestige" : "level"}
        >
          <i
            className={styles.xpFill}
            style={{ width: `${(xp?.progress ?? 0) * 100}%` }}
          />
        </div>
      </Tooltip>
      <div className={styles.minimapSlot}>
        <Minimap sessionId={sessionId} {...minimap} />
      </div>
      <div className={styles.heartSlot}>
        <HeartGauge hp={hp} />
      </div>
      <div className={styles.apmp}>
        <Tooltip
          content={
            <HudTip
              title={t("hud.ap.title")}
              detail={t(fighting ? "hud.apmp.fight" : "hud.apmp.total")}
            />
          }
        >
          <div
            className={styles.badge}
            data-kind="ap"
            data-fight={fighting || undefined}
            role="status"
            aria-label={t("hud.ap.title")}
          >
            <StarIcon />
            <b className={styles.badgeValue}>{apMp?.ap ?? 0}</b>
          </div>
        </Tooltip>
        <Tooltip
          content={
            <HudTip
              title={t("hud.mp.title")}
              detail={t(fighting ? "hud.apmp.fight" : "hud.apmp.total")}
            />
          }
        >
          <div
            className={styles.badge}
            data-kind="mp"
            data-fight={fighting || undefined}
            role="status"
            aria-label={t("hud.mp.title")}
          >
            <BootIcon />
            <b className={styles.badgeValue}>{apMp?.mp ?? 0}</b>
            {fighting && mpCost !== null && mpCost > 0 && (
              <span
                className={styles.mpCost}
                data-part="mp-cost"
                title={t("hud.apmp.mpCost", { mp: mpCost })}
              >
                -{mpCost}
              </span>
            )}
          </div>
        </Tooltip>
      </div>
      {sheet === null ? (
        <div className={styles.who} aria-busy="true">
          <span className={styles.skeleton} data-size="name" />
          <span className={styles.skeleton} data-size="line" />
          <span className={styles.skeleton} data-size="row" />
          <span className={styles.skeleton} data-size="row" />
          <span className={styles.skeleton} data-size="row" />
        </div>
      ) : (
        <div className={styles.who}>
          <b className={styles.name}>{sheet.name}</b>
          <span className={styles.classLevel}>
            {t("hud.sheet.classLevel", {
              class: sheet.className,
              level: sheet.level,
            })}
          </span>
          <SheetRow
            label={t("hud.sheet.pods")}
            hint={t("hud.sheet.podsHint")}
            bar={gaugeRatio(sheet.pods, sheet.podsMax)}
            kind="pods"
            figure={t("ui.gauge.value", {
              value: formatNumber(sheet.pods),
              max: formatNumber(sheet.podsMax),
            })}
          />
          <SheetRow
            label={t("hud.sheet.energy")}
            hint={t("hud.sheet.energyHint")}
            bar={gaugeRatio(sheet.energy, sheet.energyMax)}
            kind="energy"
            figure={t("ui.gauge.value", {
              value: formatNumber(sheet.energy),
              max: formatNumber(sheet.energyMax),
            })}
          />
          <SheetRow
            label={t("hud.sheet.kamas")}
            hint={t("hud.sheet.kamasHint")}
            figure={formatNumber(sheet.kamas)}
            gold
          />
        </div>
      )}
      {companion !== undefined && companion.signs.length > 0 && (
        <div className={styles.companionSlot}>
          <CompanionBadge {...companion} />
        </div>
      )}
      <MenuButtons
        {...menu}
        className={[
          menu.className,
          plusMenu !== undefined && !fighting && styles.menuShifted,
        ]
          .filter(Boolean)
          .join(" ")}
      />
      {plusMenu !== undefined && <PlusMenu {...plusMenu} fighting={fighting} />}
      {frigostSearch !== undefined && (
        <FrigostSearchButton {...frigostSearch} fighting={fighting} />
      )}
      <QuickBar sessionId={sessionId} {...quickBar} />
    </section>
  );
}

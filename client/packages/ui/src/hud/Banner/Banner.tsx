import type { BannerSheet } from "@dc/game-core";
import type { CSSProperties, ReactElement, ReactNode } from "react";

import { gaugeRatio } from "../../components/Gauge";
import { Tooltip } from "../../components/Tooltip";
import { formatNumber, toRoman } from "../../format";
import { t } from "../../i18n";
import { HUD_ART } from "../artIcons.generated";
import { CompanionBadge, type CompanionBadgeProps } from "../CompanionBadge";
import {
  FrigostSearchButton,
  type FrigostSearchButtonProps,
} from "../FrigostSearchButton";
import { HeartGauge } from "../HeartGauge";
import { HudTip } from "../HudTip";
import { HUD_TEXTURES } from "../hudTextures.generated";
import { MapFightsButton, type MapFightsButtonProps } from "../MapFightsButton";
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
  /** Botón «Peleas del mapa» (sprint 47, H18 y H19); sin él no se pinta. */
  mapFights?: MapFightsButtonProps;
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

/**
 * Pergamino del banner y listón de madera del borde (loom, `tools/art/hud-textures.tx.js`, aprobados
 * por el usuario el 29-oct-2026). Van en `style` porque son `data:` URI generadas.
 */
const BANNER_STYLE: CSSProperties = {
  backgroundImage: `url(${HUD_TEXTURES.parchment.src})`,
  backgroundSize: `calc(${HUD_TEXTURES.parchment.size} * var(--u))`,
};
const RAIL_STYLE: CSSProperties = {
  backgroundImage: `url(${HUD_TEXTURES.wood.src})`,
  backgroundSize: `calc(${HUD_TEXTURES.wood.size} * var(--u))`,
};

/** Cristal de los PA (vex, `tools/art/hud-icons.vx.js`); el número va encima. */
function StarIcon(): ReactElement {
  return (
    <img
      className={styles.badgeArt}
      src={HUD_ART.apBadge}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}

/** Medallón con alas de los PM (vex, `tools/art/hud-icons.vx.js`); el número va encima. */
function BootIcon(): ReactElement {
  return (
    <img
      className={styles.badgeArt}
      src={HUD_ART.mpBadge}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}

/**
 * Banner inferior del HUD (sprint 16, T4): XP, minimapa, corazón, PA y PM, ficha, botones de menú
 * y accesos rápidos. Recibe los datos ya seleccionados (`@dc/game-core`, `selectors/hud`); el
 * pegamento con la sesión activa vive en `apps/web` (T6). Estados: normal, sin personaje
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
  mapFights,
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
      style={BANNER_STYLE}
      aria-label={t("hud.banner")}
      data-session={sessionId}
      data-state={sheet === null ? "empty" : fighting ? "fight" : "world"}
    >
      <span className={styles.rail} style={RAIL_STYLE} aria-hidden="true" />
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
      {mapFights !== undefined && (
        <MapFightsButton {...mapFights} fighting={fighting} />
      )}
      <QuickBar sessionId={sessionId} {...quickBar} />
    </section>
  );
}

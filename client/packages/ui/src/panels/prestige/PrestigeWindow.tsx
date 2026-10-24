/**
 * Ventana Prestigio de Demonis (sprint 28, T7; D §3.12, `PrestigeRuntime.java:36-48`): cabecera con
 * el rango en romano, barra de XP del rango con porcentaje de dos decimales, diez medallas
 * seleccionables y dos tarjetas con el bonus actual y el del rango elegido.
 *
 * Presentacional: recibe el `PrestigeState` de la sesión (`state.demonis.prestige`, `null` hasta el
 * primer `ZPR|S`) y el nivel del personaje. El host pide `prestigeOpen` al abrirla; cada `ZPR|S`
 * posterior actualiza la ventana sin más peticiones.
 */

import {
  PRESTIGE_LEVEL,
  type PrestigeBonus,
  type PrestigeState,
} from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { Window } from "../../components/Window";
import { formatNumber, toRoman } from "../../format";
import { t } from "../../i18n";
import styles from "./PrestigeWindow.module.css";

export interface PrestigeWindowProps {
  /** `state.demonis.prestige`; `null` mientras no ha llegado el primer `ZPR|S` (cargando). */
  prestige: PrestigeState | null;
  /** Nivel del personaje; por debajo de 200 solo se ve el catálogo. */
  level: number | null;
  /** Aviso en rojo (por ejemplo, una petición rechazada). */
  error?: string | null;
  onClose: () => void;
  initialPosition?: { x: number; y: number };
}

type BonusKey = keyof PrestigeBonus;

/** Las 6 filas de una tarjeta, en el orden de `Tier.wire`. */
const ROWS: ReadonlyArray<{ key: BonusKey; percent: boolean }> = [
  { key: "vitality", percent: false },
  { key: "attributes", percent: false },
  { key: "damage", percent: false },
  { key: "percentDamage", percent: true },
  { key: "resistancePercent", percent: true },
  { key: "range", percent: false },
];

const percentFormat = new Intl.NumberFormat("es-ES", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** `25,00` para `2500` (porcentaje 0..10000 del servidor). */
export function formatPrestigePercent(percent: number): string {
  return percentFormat.format(percent / 100);
}

function BonusCard({
  title,
  bonus,
  part,
}: {
  title: string;
  bonus: PrestigeBonus | null;
  part: string;
}): ReactElement {
  return (
    <section className={styles.card} data-part={part} aria-label={title}>
      <h3>{title}</h3>
      <ul>
        {ROWS.map(({ key, percent }) => {
          const value = bonus?.[key];
          return (
            <li key={key} data-row={key}>
              <span>{t(`panels.prestige.stat.${key}`)}</span>
              <b data-zero={value === 0 || value === undefined || undefined}>
                {value === undefined
                  ? "-"
                  : value === 0
                    ? "0"
                    : `+${formatNumber(value)}${percent ? " %" : ""}`}
              </b>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Body({
  prestige,
  level,
  error,
}: {
  prestige: PrestigeState | null;
  level: number | null;
  error: string | null | undefined;
}): ReactElement {
  const [picked, setPicked] = useState<number | null>(null);
  if (prestige === null) {
    return (
      <p className={styles.muted} data-state="loading">
        {t("panels.prestige.loading")}
      </p>
    );
  }
  const { rank, max } = prestige;
  const maxed = rank >= max;
  const locked = level !== null && level < PRESTIGE_LEVEL;
  const selected = picked ?? Math.min(rank + 1, max);
  const tier = prestige.tiers?.find((x) => x.rank === selected) ?? null;
  const tierBonus =
    tier !== null ? tier.bonus : selected === rank + 1 ? prestige.next : null;
  const state = !prestige.enabled
    ? "disabled"
    : locked
      ? "locked"
      : maxed
        ? "max"
        : "normal";
  const fill = maxed ? 100 : Math.min(100, Math.max(0, prestige.percent / 100));
  return (
    <div className={styles.root} data-state={state}>
      {!prestige.enabled && (
        <p className={styles.band} data-part="disabled" role="status">
          {t("panels.prestige.disabled")}
        </p>
      )}
      <header className={styles.head}>
        <h2 data-part="heading">
          {t("panels.prestige.heading", { rank: toRoman(rank) })}
        </h2>
        <span data-part="rank">{t("panels.prestige.rank", { rank, max })}</span>
      </header>
      {locked ? (
        <p className={styles.notice} data-part="locked">
          {t("panels.prestige.locked", { level: PRESTIGE_LEVEL })}
        </p>
      ) : (
        <div className={styles.progress}>
          <div className={styles.figures}>
            <span data-part="xp">
              {maxed
                ? t("panels.prestige.maxed")
                : t("panels.prestige.progress", {
                    xp: formatNumber(prestige.xp),
                    needed: formatNumber(prestige.needed),
                  })}
            </span>
            <b data-part="percent">
              {maxed
                ? "100,00 %"
                : `${formatPrestigePercent(prestige.percent)} %`}
            </b>
          </div>
          <div
            className={styles.bar}
            role="progressbar"
            aria-label={t("panels.prestige.bar")}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(fill * 100) / 100}
          >
            <i style={{ width: `${fill}%` }} />
          </div>
          {!maxed && (
            <span className={styles.remaining} data-part="remaining">
              {t("panels.prestige.remaining", {
                remaining: formatNumber(prestige.remaining),
              })}
            </span>
          )}
        </div>
      )}
      <div
        className={styles.medals}
        role="toolbar"
        aria-label={t("panels.prestige.medals")}
      >
        {Array.from({ length: max }, (_, i) => i + 1).map((r) => (
          <button
            key={r}
            type="button"
            className={styles.medal}
            data-medal={r}
            data-tone={r <= rank ? "done" : r === rank + 1 ? "next" : "todo"}
            aria-pressed={r === selected}
            aria-label={t("panels.prestige.medal", { rank: toRoman(r) })}
            onClick={() => setPicked(r)}
          >
            {toRoman(r)}
          </button>
        ))}
      </div>
      <div className={styles.cards}>
        <BonusCard
          title={t("panels.prestige.current")}
          bonus={prestige.bonus}
          part="current-bonus"
        />
        <BonusCard
          title={t("panels.prestige.tier", { rank: toRoman(selected) })}
          bonus={tierBonus}
          part="tier-bonus"
        />
      </div>
      {error != null && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function PrestigeWindow({
  prestige,
  level,
  error,
  onClose,
  initialPosition = { x: 388, y: 16 },
}: PrestigeWindowProps): ReactElement {
  return (
    <Window
      id="prestige"
      title={t("panels.prestige.title")}
      width={420}
      height={520}
      initialPosition={initialPosition}
      onClose={onClose}
    >
      <Body prestige={prestige} level={level} error={error} />
    </Window>
  );
}

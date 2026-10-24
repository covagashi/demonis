/**
 * «Estadísticas» de un modelo en el mercadillo (sprint 25, T7; maqueta aprobada v14, `comercio.js`
 * `stats(m)`): ventana aparte de 640×420 con el periodo (24 h, 7 días, 30 días), el origen
 * (Jugadores, Automático, Ambos; por defecto Ambos = 2, `HdvSaleStore.java:177`), una gráfica en SVG
 * propio con barras de unidades vendidas por cubeta y la línea del precio medio por unidad
 * (`kamas / unidades`), leyenda, tooltip por cubeta y los totales del periodo.
 *
 * Datos: `YHM|<req>|M|<modelo>|<días>|<origen>` (`feature/hdv/HdvMarketProtocol.java:31-34`), cubetas
 * de 1 h con 1 día y de 1 día con 7 o 30 (`hdvMarketSeries`). Pide al abrirse y al cambiar periodo
 * u origen; si la ventana local de 400 ms rechaza la petición, la repite una vez al vencer
 * (`useRetriedRead`). Estados: cargando, actualizando (`busy` o reintento), `unavailable`,
 * `invalid`, sin ventas y normal.
 */

import {
  buildModelIndex,
  HDV_MARKET_WINDOW_MS,
  type HdvMarketSlot,
  hdvMarketSeries,
  type Intent,
  type IntentResult,
  type LangData,
  type SessionState,
  selectHdvMarketQuery,
  selectHdvStats,
} from "@dc/game-core";
import { type ReactElement, useEffect, useMemo, useRef, useState } from "react";

import { Window } from "../../components/Window";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import styles from "./HdvStats.module.css";
import { formatDayMonth, formatHour } from "./hdvFormat";
import { useRetriedRead } from "./SalesHistory";

type MarketIntent = Extract<Intent, { type: "hdvMarketQuery" }>;
type MarketDays = MarketIntent["days"];
type MarketSource = MarketIntent["source"];

const DAYS: readonly MarketDays[] = [1, 7, 30];
const SOURCES: readonly MarketSource[] = [0, 1, 2];
const DAY_MS = 86_400_000;

/** Lienzo de la gráfica (unidades del `viewBox`). */
const VB_W = 600;
const VB_H = 210;
const PAD_L = 34;
const PAD_R = 54;
const PAD_T = 14;
const PAD_B = 24;
const PLOT_W = VB_W - PAD_L - PAD_R;
const PLOT_H = VB_H - PAD_T - PAD_B;
const TICK_FONT = 10;

export interface MarketStatsProps {
  state: SessionState;
  lang: LangData;
  templateId: number;
  onIntent: (intent: Intent) => IntentResult;
  onClose: () => void;
  iconFor?: ((templateId: number) => string | null) | undefined;
}

/** Tope del eje: 1, 2 o 5 por potencia de 10, por encima de `value`. */
function niceMax(value: number): number {
  if (value <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 5, 10]) {
    if (step * pow >= value) return step * pow;
  }
  return 10 * pow;
}

function slotLabel(slot: HdvMarketSlot, hourly: boolean): string {
  return hourly
    ? t("panels.hdv.stats.hour", { h: formatHour(slot.start) })
    : formatDayMonth(slot.start);
}

/** Cada cuántas cubetas se rotula el eje de tiempo. */
function labelEvery(count: number, hourly: boolean): number {
  if (hourly) return 4;
  return count > 10 ? 5 : 1;
}

function Chart({
  slots,
  hourly,
}: {
  slots: readonly HdvMarketSlot[];
  hourly: boolean;
}): ReactElement {
  const [hover, setHover] = useState<number | null>(null);
  const n = Math.max(1, slots.length);
  const step = PLOT_W / n;
  const barW = Math.max(2, Math.min(40, step * 0.62));
  const maxUnits = niceMax(Math.max(0, ...slots.map((s) => s.units)));
  const maxPrice = niceMax(Math.max(0, ...slots.map((s) => s.average ?? 0)));
  const x = (i: number): number => PAD_L + step * i + step / 2;
  const yUnits = (u: number): number =>
    PAD_T + PLOT_H - (u / maxUnits) * PLOT_H;
  const yPrice = (p: number): number =>
    PAD_T + PLOT_H - (p / maxPrice) * PLOT_H;
  const points = slots
    .map((s, i) => (s.average === null ? null : `${x(i)},${yPrice(s.average)}`))
    .filter((p): p is string => p !== null);
  const every = labelEvery(slots.length, hourly);
  const shown = hover === null ? null : (slots[hover] ?? null);

  return (
    <div className={styles.chartBox}>
      <svg
        className={styles.chart}
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        role="img"
        aria-label={t(
          hourly
            ? "panels.hdv.stats.chartHourly"
            : "panels.hdv.stats.chartDaily",
        )}
        onMouseLeave={() => setHover(null)}
      >
        <line
          className={styles.axis}
          x1={PAD_L}
          x2={VB_W - PAD_R}
          y1={PAD_T + PLOT_H}
          y2={PAD_T + PLOT_H}
        />
        <line
          className={styles.grid}
          x1={PAD_L}
          x2={VB_W - PAD_R}
          y1={PAD_T}
          y2={PAD_T}
        />
        <line
          className={styles.grid}
          x1={PAD_L}
          x2={VB_W - PAD_R}
          y1={PAD_T + PLOT_H / 2}
          y2={PAD_T + PLOT_H / 2}
        />
        <text
          className={styles.tickUnits}
          fontSize={TICK_FONT}
          x={PAD_L - 6}
          y={PAD_T + 4}
        >
          {formatNumber(maxUnits)}
        </text>
        <text
          className={styles.tickUnits}
          fontSize={TICK_FONT}
          x={PAD_L - 6}
          y={PAD_T + PLOT_H + 4}
        >
          0
        </text>
        <text
          className={styles.tickPrice}
          fontSize={TICK_FONT}
          x={VB_W - PAD_R + 6}
          y={PAD_T + 4}
        >
          {formatNumber(maxPrice)}
        </text>
        {slots.map((s, i) => {
          const h = (s.units / maxUnits) * PLOT_H;
          return (
            <g key={s.start}>
              {s.units > 0 && (
                <rect
                  className={styles.bar}
                  data-hover={hover === i || undefined}
                  x={x(i) - barW / 2}
                  y={yUnits(s.units)}
                  width={barW}
                  height={h}
                  rx={Math.min(4, barW / 4)}
                />
              )}
              {i % every === 0 && (
                <text
                  className={styles.tickX}
                  fontSize={TICK_FONT}
                  x={x(i)}
                  y={VB_H - 8}
                >
                  {slotLabel(s, hourly)}
                </text>
              )}
              {/* Zona de la cubeta para el tooltip (también con el teclado). */}
              {/* biome-ignore lint/a11y/noStaticElementInteractions: el tooltip también abre con el foco */}
              <rect
                className={styles.hit}
                x={PAD_L + step * i}
                y={PAD_T}
                width={step}
                height={PLOT_H}
                tabIndex={0}
                aria-label={tooltipText(s, hourly)}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
              />
            </g>
          );
        })}
        {points.length > 1 && (
          <polyline className={styles.line} points={points.join(" ")} />
        )}
        {slots.map((s, i) =>
          s.average === null ? null : (
            <circle
              key={`p${s.start}`}
              className={styles.dot}
              cx={x(i)}
              cy={yPrice(s.average)}
              r={hover === i ? 5 : 4}
            />
          ),
        )}
      </svg>
      {shown !== null && hover !== null && (
        <div
          className={styles.tooltip}
          role="tooltip"
          style={{
            left: `${(x(hover) / VB_W) * 100}%`,
          }}
        >
          {tooltipText(shown, hourly)}
        </div>
      )}
    </div>
  );
}

function tooltipText(slot: HdvMarketSlot, hourly: boolean): string {
  const when = slotLabel(slot, hourly);
  if (slot.units === 0) return t("panels.hdv.stats.tipEmpty", { when });
  return t("panels.hdv.stats.tip", {
    when,
    units: formatNumber(slot.units),
    price: formatNumber(slot.average ?? 0),
  });
}

export function MarketStats({
  state,
  lang,
  templateId,
  onIntent,
  onClose,
  iconFor,
}: MarketStatsProps): ReactElement {
  const [days, setDays] = useState<MarketDays>(7);
  const [source, setSource] = useState<MarketSource>(2);
  const read = useRetriedRead(onIntent, HDV_MARKET_WINDOW_MS);

  // Una petición por modelo, periodo y origen (el ref evita la doble del modo estricto).
  const asked = useRef<string | null>(null);
  useEffect(() => {
    const key = `${templateId}|${days}|${source}`;
    if (asked.current === key) return;
    asked.current = key;
    read({ type: "hdvMarketQuery", templateId, days, source });
  }, [read, templateId, days, source]);

  const name = useMemo(
    () => buildModelIndex(lang, []).get(templateId)?.name ?? `#${templateId}`,
    [lang, templateId],
  );
  const { market } = selectHdvStats(state);
  const query = selectHdvMarketQuery(state);
  const mine =
    query !== null &&
    query.templateId === templateId &&
    query.days === days &&
    query.source === source;
  const data = mine ? market.data : null;
  const updating = market.loading || market.status === "busy" || !mine;
  const series = useMemo(() => {
    if (data === null) return null;
    const range = Math.max(1, Math.round((data.until - data.since) / DAY_MS));
    return hdvMarketSeries(data, range <= 1 ? 1 : range);
  }, [data]);
  const hourly = series !== null && series.bucketMs < DAY_MS;

  let content: ReactElement;
  if (mine && !market.loading && market.status === "unavailable") {
    content = (
      <p className={styles.state} role="alert">
        {t("panels.hdv.stats.unavailable")}
      </p>
    );
  } else if (mine && !market.loading && market.status === "invalid") {
    content = (
      <p className={styles.state} role="alert">
        {t("panels.hdv.stats.invalid")}
      </p>
    );
  } else if (series === null) {
    content = (
      <p className={styles.state} role="status" aria-busy="true">
        {t("panels.hdv.stats.loading")}
      </p>
    );
  } else {
    content = (
      <>
        <Chart slots={series.slots} hourly={hourly} />
        {series.units === 0 && (
          <p className={styles.chartEmpty}>{t("panels.hdv.stats.empty")}</p>
        )}
        <div className={styles.legend}>
          <span>
            <i className={styles.legendLine} />
            {t("panels.hdv.stats.legendPrice")}
          </span>
          <span>
            <i className={styles.legendBar} />
            {t("panels.hdv.stats.legendUnits")}
          </span>
        </div>
        <div className={styles.chips}>
          <span className={styles.chip}>
            {t("panels.hdv.stats.sold", { n: formatNumber(series.units) })}
          </span>
          <span className={styles.chip}>
            {t("panels.hdv.stats.total", { n: formatNumber(series.kamas) })}
          </span>
          <span className={styles.chip}>
            {t("panels.hdv.stats.min", {
              n: series.min === null ? "-" : formatNumber(series.min),
            })}
          </span>
          <span className={styles.chip}>
            {t("panels.hdv.stats.max", {
              n: series.max === null ? "-" : formatNumber(series.max),
            })}
          </span>
          <span className={styles.chip}>
            {t(`panels.hdv.stats.originChip.${source}`)}
          </span>
        </div>
      </>
    );
  }

  const icon = iconFor?.(templateId) ?? null;
  return (
    <Window
      id="hdvStats"
      title={t("panels.hdv.stats")}
      width={640}
      height={420}
      onClose={onClose}
    >
      <div className={styles.root}>
        <div className={styles.titleBar}>
          <b>
            {icon && (
              <img
                className={styles.icon24}
                src={icon}
                alt=""
                draggable={false}
              />
            )}
            {name}
          </b>
          <span>
            {updating && data !== null && (
              <em className={styles.updating} role="status">
                {t("panels.hdv.updating")}
              </em>
            )}
            {t(`panels.hdv.stats.period.${days}`)}
          </span>
        </div>
        <div className={styles.controls}>
          <fieldset className={styles.segment}>
            <legend>{t("panels.hdv.stats.periodLabel")}</legend>
            {DAYS.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={d === days}
                onClick={() => setDays(d)}
              >
                {t(`panels.hdv.stats.days.${d}`)}
              </button>
            ))}
          </fieldset>
          <fieldset className={styles.segment}>
            <legend>{t("panels.hdv.stats.originLabel")}</legend>
            {SOURCES.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={s === source}
                onClick={() => setSource(s)}
              >
                {t(`panels.hdv.stats.origin.${s}`)}
              </button>
            ))}
          </fieldset>
        </div>
        {content}
      </div>
    </Window>
  );
}

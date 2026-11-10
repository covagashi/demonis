/**
 * Ficha del modelo seleccionado del HDV (sprint 25, T6; maqueta v14 `25-mercadillo`): cabecera con
 * nombre y nivel, icono y pods, pestañas «Efectos», «Condiciones» y «Panoplia», tabla de ofertas
 * x1 / x10 / x100 con «Comprar» por fila y «Precio medio». Presentacional: recibe la vista de
 * `selectHdvBuyView` y avisa con `onBuy(lineId, lot)`; la confirmación la pinta `HdvWindow`.
 */

import {
  describeItemEffects,
  type HdvBuyView,
  type HdvOfferRow,
  type HdvSelectedView,
  type LangData,
} from "@dc/game-core";
import { type ReactElement, type ReactNode, useMemo, useState } from "react";

import { Button } from "../../components/Button";
import { Tabs } from "../../components/Tabs";
import { Tooltip } from "../../components/Tooltip";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import { itemName, itemPods } from "../inventory/lookup";
import { showItemSheet } from "../item-sheet/store";
import styles from "./HdvWindow.module.css";
import {
  conditionLines,
  itemSetInfo,
  monsterName,
  setEffectText,
} from "./hdvText";

type Lot = HdvOfferRow["lot"];
const LOTS: readonly Lot[] = [1, 10, 100];

/** Una línea del HDV con sus hasta tres lotes (la vista los agrupa por lote). */
export interface HdvLineRow {
  lineId: number;
  templateId: number;
  lots: ReadonlyMap<Lot, HdvOfferRow>;
}

/**
 * Filas de la tabla: una por línea, con el precio de cada lote en su columna. Orden por el menor
 * precio por unidad de la línea y después por `lineId` (orden de presentación, no de reglas).
 */
export function lineRows(selected: HdvSelectedView): HdvLineRow[] {
  const byLine = new Map<number, Map<Lot, HdvOfferRow>>();
  const templateOf = new Map<number, number>();
  for (const group of selected.groups) {
    for (const row of group.rows) {
      let lots = byLine.get(row.lineId);
      if (lots === undefined) {
        lots = new Map();
        byLine.set(row.lineId, lots);
      }
      lots.set(group.lot, row);
      templateOf.set(row.lineId, row.templateId);
    }
  }
  const unit = (lots: ReadonlyMap<Lot, HdvOfferRow>): number =>
    Math.min(...[...lots.values()].map((r) => r.unitPrice));
  return [...byLine.entries()]
    .map(([lineId, lots]) => ({
      lineId,
      templateId: templateOf.get(lineId) ?? selected.templateId,
      lots,
    }))
    .sort((a, b) => unit(a.lots) - unit(b.lots) || a.lineId - b.lineId);
}

/** Lote que compra «Comprar» si no se ha elegido otro: el primero que tenga precio. */
function defaultLot(row: HdvLineRow): Lot {
  return LOTS.find((lot) => row.lots.has(lot)) ?? 1;
}

export interface HdvSheetProps {
  view: HdvBuyView;
  selected: HdvSelectedView;
  lang: LangData;
  iconFor?: ((templateId: number) => string | null) | undefined;
  onBuy: (row: HdvOfferRow) => void;
}

function effectClass(text: string): string {
  return /^\s*-/.test(text) ? (styles.fxNeg ?? "") : "";
}

function Icon({
  src,
  className,
}: {
  src: string | null | undefined;
  className: string | undefined;
}): ReactElement {
  return src ? (
    <img className={className} src={src} alt="" draggable={false} />
  ) : (
    <span className={className} aria-hidden="true" />
  );
}

function EffectsTab({
  lang,
  templateId,
}: {
  lang: LangData;
  templateId: number;
}): ReactElement {
  const effects = useMemo(() => {
    const seen = new Map<string, number>();
    return describeItemEffects(
      { templateId, effects: [] },
      lang,
      "template",
    ).map((effect) => {
      const base = `${effect.id}:${effect.text}`;
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      return { text: effect.text, key: `${base}:${n}` };
    });
  }, [lang, templateId]);
  if (effects.length === 0) {
    return <p className={styles.fxEmpty}>{t("panels.hdv.noEffects")}</p>;
  }
  return (
    <ul className={styles.fx}>
      {effects.map((e) => (
        <li key={e.key} className={effectClass(e.text)}>
          {e.text}
        </li>
      ))}
    </ul>
  );
}

function ConditionsTab({
  level,
  conditions,
}: {
  level: number | null;
  conditions: string;
}): ReactElement {
  const lines = conditionLines(conditions);
  return (
    <ul className={styles.fx}>
      {level !== null && (
        <li className={styles.fxPlain}>
          {t("panels.hdv.minLevel", { level })}
        </li>
      )}
      {lines.map((line) => (
        <li key={line} className={styles.fxPlain}>
          {line}
        </li>
      ))}
      {level === null && lines.length === 0 && (
        <li className={styles.fxPlain}>{t("panels.hdv.noConditions")}</li>
      )}
    </ul>
  );
}

function SetTab({
  lang,
  setId,
  itemSet,
}: {
  lang: LangData;
  setId: number;
  itemSet: HdvSelectedView["itemSet"];
}): ReactElement {
  const info = itemSetInfo(lang, setId);
  const data = itemSet?.data ?? null;
  const busy =
    itemSet === null ||
    itemSet.status === "loading" ||
    itemSet.status === "busy" ||
    itemSet.status === "idle";
  const tierText = (effects: readonly { id: number; p1?: number | null }[]) =>
    effects
      .map((e) => setEffectText(lang, e))
      .filter((x): x is string => x !== null);
  return (
    <div className={styles.set}>
      <p className={styles.setHead}>
        <b>{info?.name ?? `#${setId}`}</b>
        {data !== null && (
          <span>
            {t("panels.hdv.setActive", {
              n: data.active,
              total: info?.pieces.length ?? data.tiers.length + 1,
            })}
          </span>
        )}
        {data?.mixed === true && (
          <span className={styles.chip}>{t("panels.hdv.setMixed")}</span>
        )}
      </p>
      {info !== null && info.pieces.length > 0 && (
        <p className={styles.setPieces}>
          {info.pieces.map((id) => itemName(lang, id)).join(" · ")}
        </p>
      )}
      {busy && (
        <p className={styles.setBusy} role="status">
          {t("panels.hdv.setBusy")}
        </p>
      )}
      {data !== null && (
        <ul className={styles.tiers}>
          {data.tiers.map((tier) => (
            <li key={tier.pieces}>
              <b>{t("panels.hdv.setTier", { n: tier.pieces })}</b>
              <span>{tierText(tier.effects).join(", ")}</span>
            </li>
          ))}
        </ul>
      )}
      {data !== null && data.conditional.length > 0 && (
        <>
          <p className={styles.setNote}>{t("panels.hdv.setConditional")}</p>
          <ul className={styles.tiers}>
            {data.conditional.map((tier) => (
              <li key={tier.pieces}>
                <b>{t("panels.hdv.setTier", { n: tier.pieces })}</b>
                <span>{tierText(tier.effects).join(", ")}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Offers({
  view,
  selected,
  iconFor,
  onBuy,
}: Omit<HdvSheetProps, "lang">): ReactElement {
  const rows = lineRows(selected);
  // Lote elegido por línea (clic en un precio); sin elegir, el primero con precio.
  const [chosen, setChosen] = useState<ReadonlyMap<number, Lot>>(new Map());
  let body: ReactNode;
  if (selected.loadingLines || rows.length === 0) {
    body = (
      <tr className={styles.noteRow}>
        <td
          colSpan={5}
          className={styles.offersNote}
          {...(selected.loadingLines ? { role: "status" } : {})}
        >
          {selected.loadingLines
            ? t("panels.hdv.loadingOffers")
            : t("panels.hdv.noOffers")}
        </td>
      </tr>
    );
  } else {
    body = rows.map((row) => {
      const picked = chosen.get(row.lineId);
      const lot =
        picked !== undefined && row.lots.has(picked) ? picked : defaultLot(row);
      const offer = row.lots.get(lot) as HdvOfferRow;
      const poor = !offer.affordable;
      const blocked = view.buyPending;
      const reason = poor
        ? t("panels.hdv.noKamas")
        : blocked
          ? t("panels.hdv.buyPending")
          : null;
      const button = (
        <Button
          size="s"
          variant="primary"
          className={styles.buy}
          disabled={poor || blocked}
          loading={offer.pending}
          onClick={() => {
            if (!poor && !blocked) onBuy(offer);
          }}
        >
          {t("panels.hdv.buy")}
        </Button>
      );
      return (
        <tr
          key={row.lineId}
          className={styles.offerRow}
          data-line={row.lineId}
          onContextMenu={(event) => {
            event.preventDefault();
            showItemSheet({
              templateId: row.templateId,
              effects: offer.effects,
              rarity: offer.rarity.tier,
            });
          }}
        >
          <td className={styles.offerIcon}>
            <Icon src={iconFor?.(row.templateId)} className={styles.icon24} />
          </td>
          {LOTS.map((l) => {
            const cell = row.lots.get(l);
            if (cell === undefined) {
              return (
                <td key={l} className={styles.dash}>
                  -
                </td>
              );
            }
            return (
              <td key={l}>
                <button
                  type="button"
                  className={styles.price}
                  // Solo hay que elegir lote si la línea tiene más de uno.
                  aria-pressed={row.lots.size > 1 ? l === lot : undefined}
                  data-best={cell.best || undefined}
                  aria-label={t("panels.hdv.priceOf", {
                    lot: l,
                    price: formatNumber(cell.price),
                  })}
                  onClick={() =>
                    setChosen((prev) => new Map(prev).set(row.lineId, l))
                  }
                >
                  {formatNumber(cell.price)}
                </button>
              </td>
            );
          })}
          <td className={styles.buyCell}>
            {reason === null ? (
              button
            ) : (
              <Tooltip content={reason} side="left">
                {button}
              </Tooltip>
            )}
          </td>
        </tr>
      );
    });
  }
  return (
    <table className={styles.offers} aria-label={t("panels.hdv.offers")}>
      <thead>
        <tr className={styles.offerHead}>
          <th scope="col">
            <span className={styles.srOnly}>{t("panels.hdv.icon")}</span>
          </th>
          {LOTS.map((l) => (
            <th key={l} scope="col">
              {t("panels.hdv.lot", { lot: l })}
            </th>
          ))}
          <th scope="col">
            <span className={styles.srOnly}>{t("panels.hdv.action")}</span>
          </th>
        </tr>
      </thead>
      <tbody className={styles.offerBody}>{body}</tbody>
    </table>
  );
}

export function HdvSheet({
  view,
  selected,
  lang,
  iconFor,
  onBuy,
}: HdvSheetProps): ReactElement {
  const model = selected.model;
  const name =
    model?.name ??
    (view.soulType
      ? monsterName(lang, selected.templateId)
      : itemName(lang, selected.templateId));
  const setId = model?.setId ?? null;
  const setStatus = selected.itemSet?.status;
  const setDisabled =
    setId === null || setStatus === "none" || setStatus === "missing";
  const [tab, setTab] = useState("effects");
  const current = setDisabled && tab === "set" ? "effects" : tab;
  return (
    <section
      className={styles.sheet}
      aria-label={t("panels.hdv.sheet", { name })}
    >
      <header className={styles.sheetTitle}>
        <b>{name}</b>
        {model !== null && (
          <span>{t("panels.hdv.level", { level: model.level })}</span>
        )}
      </header>
      <div className={styles.card}>
        <div className={styles.art}>
          <Icon
            src={iconFor?.(selected.templateId)}
            className={styles.icon96}
          />
          {!view.soulType && (
            <small>
              {t("panels.hdv.pods", {
                n: itemPods(lang, selected.templateId),
              })}
            </small>
          )}
        </div>
        <Tabs
          className={styles.tabs ?? ""}
          value={current}
          onValueChange={setTab}
          items={[
            {
              value: "effects",
              label: t("panels.hdv.tab.effects"),
              content: (
                <EffectsTab lang={lang} templateId={selected.templateId} />
              ),
            },
            {
              value: "conditions",
              label: t("panels.hdv.tab.conditions"),
              content: (
                <ConditionsTab
                  level={model?.level ?? null}
                  conditions={model?.conditions ?? ""}
                />
              ),
            },
            {
              value: "set",
              label: t("panels.hdv.tab.set"),
              disabled: setDisabled,
              content:
                setId === null ? null : (
                  <SetTab
                    lang={lang}
                    setId={setId}
                    itemSet={selected.itemSet}
                  />
                ),
            },
          ]}
        />
      </div>
      <Offers view={view} selected={selected} iconFor={iconFor} onBuy={onBuy} />
      <p className={styles.average}>
        {t("panels.hdv.average")}{" "}
        <b>
          {selected.average === null || selected.average <= 0
            ? "-"
            : formatNumber(selected.average)}
        </b>{" "}
        {t("panels.hdv.kamasPerUnit")}
      </p>
    </section>
  );
}

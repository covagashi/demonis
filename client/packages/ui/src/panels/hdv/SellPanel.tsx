/**
 * Mercadillo, modo venta (sprint 25, T7; maqueta aprobada v14 `25-mercadillo-venta`). Mismo cuerpo
 * de ventana que el modo compra: a la izquierda «Tu bolsa» (objetos sin equipar de los tipos del
 * `ECK10`, `selectHdvSellable`); a la derecha, el formulario del objeto elegido (lote según la
 * cantidad, precio del lote, tasa calculada al momento con `hdvTaxPreview`, «Poner a la venta») y
 * «Tus objetos en venta» (`selectHdvSellView`, el `EL` del servidor) con «Retirar».
 *
 * La tasa es la de `Hdv`: `(int)(precio * (tasa / 100))` en `float`, truncada (`GameClient.java:4774`;
 * `hdvTax` de `@dc/game-core`). Se cobra al poner el objeto y no se devuelve al retirarlo.
 *
 * Presentacional: solo llama a `onIntent` con `hdvSell` y `hdvWithdraw`.
 */

import {
  type HdvSellableItem,
  type HdvSellRow,
  hdvTaxPreview,
  type Intent,
  type IntentResult,
  type ModelIndex,
  type SessionState,
  selectHdvSellable,
  selectHdvSellView,
} from "@dc/game-core";
import { type ReactElement, type ReactNode, useState } from "react";

import { Button } from "../../components/Button";
import { List } from "../../components/List";
import { NumberInput } from "../../components/NumberInput";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import styles from "./HdvSell.module.css";
import base from "./HdvWindow.module.css";
import { formatTax } from "./hdvFormat";

type HdvLot = HdvSellableItem["lots"][number];

/** Precio máximo de un lote que acepta el servidor (`HDV_PRICE_MAX`). */
const PRICE_MAX = 2_000_000_000;
const ROW_HEIGHT = 32;

export interface SellPanelProps {
  state: SessionState;
  /** Índice de modelos del mercadillo (`buildModelIndex(lang, info.types)`). */
  index: ModelIndex;
  onIntent: (intent: Intent) => IntentResult;
  iconFor?: ((templateId: number) => string | null) | undefined;
}

function Icon({
  iconFor,
  templateId,
  className,
}: {
  iconFor: SellPanelProps["iconFor"];
  templateId: number;
  className: string | undefined;
}): ReactElement {
  const src = iconFor?.(templateId) ?? null;
  return src ? (
    <img className={className} src={src} alt="" draggable={false} />
  ) : (
    <span className={className} aria-hidden="true" />
  );
}

/** Texto del rechazo local de `hdvSell`/`hdvWithdraw`. */
function refusalText(reason: string): string {
  switch (reason) {
    case "limit":
      return t("panels.hdv.sell.refused.limit");
    case "kamas":
      return t("panels.hdv.sell.refused.kamas");
    case "notFound":
      return t("panels.hdv.sell.refused.notFound");
    default:
      return t("panels.hdv.sell.refused.invalid");
  }
}

export function SellPanel({
  state,
  index,
  onIntent,
  iconFor,
}: SellPanelProps): ReactElement | null {
  const view = selectHdvSellView(state, index);
  const bag = selectHdvSellable(state, index);
  const [guid, setGuid] = useState<number | null>(null);
  const [lot, setLot] = useState<HdvLot>(1);
  const [price, setPrice] = useState<number | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  if (view === null) return null;

  const item: HdvSellableItem | null =
    bag.find((row) => row.guid === guid) ?? null;
  const chosenLot: HdvLot =
    item === null || item.lots.includes(lot) ? lot : (item.lots[0] ?? 1);
  const validPrice =
    price !== null && Number.isSafeInteger(price) && price >= 1
      ? Math.min(price, PRICE_MAX)
      : null;
  const tax = validPrice === null ? null : hdvTaxPreview(state, validPrice);
  const poor = tax !== null && view.kamas < tax;

  const choose = (next: number): void => {
    if (next === guid) return;
    setGuid(next);
    setLot(1);
    setPrice(null);
    setRefusal(null);
  };

  const put = (): void => {
    if (item === null || validPrice === null) return;
    const result = onIntent({
      type: "hdvSell",
      guid: item.guid,
      lot: chosenLot,
      price: validPrice,
    });
    if (result.ok) {
      setPrice(null);
      setRefusal(null);
    } else {
      setRefusal(refusalText(result.reason));
    }
  };

  const withdraw = (row: HdvSellRow): void => {
    const result = onIntent({ type: "hdvWithdraw", offerId: row.lineId });
    setRefusal(result.ok ? null : refusalText(result.reason));
  };

  let blocked: string | null = null;
  if (view.full) {
    blocked = t("panels.hdv.sell.full", { max: view.maxOffers });
  } else if (poor) {
    blocked = t("panels.hdv.sell.refused.kamas");
  }

  let error: ReactNode = null;
  if (view.lastMessage === "noKamas") {
    error = t("panels.hdv.sell.refused.kamas");
  } else if (view.lastMessage === "maxOffers") {
    error = t("panels.hdv.sell.full", { max: view.maxOffers });
  }

  return (
    <div className={base.root}>
      <div className={base.left}>
        <div className={base.head}>
          <b>{t("panels.hdv.sell.bag")}</b>
          <small className={styles.headHint}>
            {t("panels.hdv.sell.bagHint")}
          </small>
        </div>
        <div className={base.listBox}>
          <List<HdvSellableItem>
            className={base.list ?? ""}
            ariaLabel={t("panels.hdv.sell.bag")}
            items={bag}
            getKey={(row) => row.guid}
            rowHeight={ROW_HEIGHT}
            selected={new Set(item === null ? [] : [item.guid])}
            onSelectionChange={(next) => {
              const [id] = [...next];
              if (typeof id === "number") choose(id);
            }}
            emptyText={t("panels.hdv.sell.bagEmpty")}
            renderRow={(row) => (
              <span className={base.model}>
                <Icon
                  iconFor={iconFor}
                  templateId={row.templateId}
                  className={base.icon28}
                />
                <b>{row.name}</b>
                <small>{t("panels.hdv.lot", { lot: row.quantity })}</small>
              </span>
            )}
          />
        </div>
        <p className={base.purse}>
          {t("panels.hdv.purse")} <b>{formatNumber(view.kamas)}</b>{" "}
          {t("panels.hdv.kamas")}
        </p>
      </div>
      <div className={base.right}>
        {(error !== null || refusal !== null) && (
          <p className={base.error} role="alert">
            {refusal ?? error}
          </p>
        )}
        {item === null ? (
          <p className={styles.choose}>{t("panels.hdv.sell.choose")}</p>
        ) : (
          <section
            className={styles.put}
            aria-label={t("panels.hdv.sell.formOf", { name: item.name })}
          >
            <div className={base.sheetTitle}>
              <b>{item.name}</b>
              <span>{t("panels.hdv.sell.have", { n: item.quantity })}</span>
            </div>
            <div className={styles.form}>
              <label className={styles.field}>
                <span>{t("panels.hdv.sell.lot")}</span>
                <select
                  className={styles.select}
                  value={String(chosenLot)}
                  onChange={(event) =>
                    setLot(Number(event.target.value) as HdvLot)
                  }
                >
                  {item.lots.map((l) => (
                    <option key={l} value={String(l)}>
                      {t("panels.hdv.lot", { lot: l })}
                    </option>
                  ))}
                </select>
              </label>
              <NumberInput
                className={styles.price ?? ""}
                label={t("panels.hdv.sell.price")}
                value={price}
                min={1}
                max={PRICE_MAX}
                onValueChange={(next) => {
                  setPrice(next);
                  setRefusal(null);
                }}
              />
              <Button
                variant="primary"
                className={styles.putButton ?? ""}
                disabled={validPrice === null || blocked !== null}
                onClick={put}
              >
                {t("panels.hdv.sell.put")}
              </Button>
            </div>
            <p className={styles.tax} data-testid="hdv-tax">
              {t("panels.hdv.sell.taxLabel")}{" "}
              <b>{tax === null ? "-" : formatNumber(tax)}</b>{" "}
              {t("panels.hdv.sell.taxRate", { rate: formatTax(view.tax) })}
            </p>
            {blocked !== null && validPrice !== null && (
              <p className={base.critError}>{blocked}</p>
            )}
          </section>
        )}
        <h5 className={styles.mineHead}>
          {t("panels.hdv.sell.mine", {
            n: view.offers.length,
            max: view.maxOffers,
          })}
          {view.sellHours > 0 && (
            <small>
              {" "}
              {t("panels.hdv.sell.expires", { h: view.sellHours })}
            </small>
          )}
        </h5>
        {view.source === "session" && (
          <p className={styles.sessionNote}>
            {t("panels.hdv.sell.sessionOnly")}
          </p>
        )}
        <ul className={styles.mine} aria-label={t("panels.hdv.sell.mineList")}>
          {view.offers.length === 0 ? (
            <li className={styles.mineEmpty}>{t("panels.hdv.sell.none")}</li>
          ) : (
            view.offers.map((row, i) => (
              <li
                // Dos ofertas pueden compartir línea, lote y precio (anexo de T1): el orden del `EL` las distingue.
                // biome-ignore lint/suspicious/noArrayIndexKey: el `EL` no trae un id por oferta
                key={`${row.lineId}-${row.lot}-${i}`}
                className={styles.mineRow}
              >
                <Icon
                  iconFor={iconFor}
                  templateId={row.templateId}
                  className={base.icon28}
                />
                <span className={styles.mineName}>
                  <b>{row.name ?? `#${row.templateId}`}</b>
                  <small>
                    {t("panels.hdv.sell.offerInfo", {
                      lot: row.lot,
                      h: row.hours,
                    })}
                  </small>
                </span>
                <b className={styles.minePrice}>{formatNumber(row.price)}</b>
                <Button
                  size="s"
                  variant="secondary"
                  onClick={() => withdraw(row)}
                  aria-label={t("panels.hdv.sell.withdrawOf", {
                    name: row.name ?? `#${row.templateId}`,
                    lot: row.lot,
                  })}
                >
                  {t("panels.hdv.sell.withdraw")}
                </Button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}

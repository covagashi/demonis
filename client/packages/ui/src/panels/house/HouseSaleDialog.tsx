/**
 * Diálogo de compra o venta de casa (`hCK`, sprint 24 T10), 360x200. Compra: nombre, vendedor y
 * precio con icono de kamas. Venta: campo de precio validado de 1 a 2 000 000 000.
 */

import type { HouseDialogView } from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { Dialog } from "../../components/Dialog";
import { TextField } from "../../components/TextField";
import { KamasIcon } from "../../fight/shared/resultParts";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import styles from "./House.module.css";

/** Precio máximo del servidor (`Integer`, `intents/house.ts`). */
const HOUSE_PRICE_MAX = 2_000_000_000;

export interface HouseSaleDialogProps {
  view: HouseDialogView;
  onBuy: () => void;
  onSell: (price: number) => void;
  onClose: () => void;
}

/** Entero de 1 a `HOUSE_PRICE_MAX` o `null`. Acepta espacios de miles. */
export function parseHousePrice(text: string): number | null {
  const clean = text.replace(/[\s  ]/g, "");
  if (!/^[0-9]+$/.test(clean)) return null;
  const n = Number(clean);
  return n >= 1 && n <= HOUSE_PRICE_MAX ? n : null;
}

export function HouseSaleDialog({
  view,
  onBuy,
  onSell,
  onClose,
}: HouseSaleDialogProps): ReactElement {
  const selling = view.mode === "sell";
  const [text, setText] = useState(view.price > 0 ? String(view.price) : "");
  const price = parseHousePrice(text);
  const invalid = selling && text !== "" && price === null;
  const name = view.name ?? t("house.defaultName");
  return (
    <Dialog
      open
      onCancel={onClose}
      onConfirm={() => {
        if (selling) {
          if (price !== null) onSell(price);
        } else {
          onBuy();
        }
      }}
      title={selling ? t("house.sell.title") : t("house.buy.title")}
      confirmLabel={selling ? t("house.sell.confirm") : t("house.buy.confirm")}
      cancelLabel={t("house.close")}
      confirmDisabled={selling && price === null}
      width={360}
      minHeight={200}
      popupProps={{ "data-testid": "house-dialog" }}
    >
      <p className={styles.houseName}>{name}</p>
      {!selling && view.ownerPseudo !== null && (
        <p className={styles.sub}>
          {t("house.buy.owner", { name: view.ownerPseudo })}
        </p>
      )}
      {selling ? (
        <div className={styles.priceField}>
          <TextField
            label={t("house.sell.priceLabel")}
            inputMode="numeric"
            autoComplete="off"
            value={text}
            maxLength={13}
            help={t("house.sell.help")}
            error={invalid ? t("house.sell.invalid") : undefined}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && price !== null) {
                e.preventDefault();
                onSell(price);
              }
            }}
          />
          <KamasIcon />
        </div>
      ) : (
        <p className={styles.price}>
          <span>{t("house.price")}</span>
          <b data-testid="house-price">{formatNumber(view.price)}</b>
          <KamasIcon />
        </p>
      )}
    </Dialog>
  );
}

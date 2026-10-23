/**
 * Diálogo de compra o venta del cercado (`RD`, sprint 24, T9). Compra si el cercado está en venta;
 * venta (con campo de precio de 1 a 2 000 000 000) si es del jugador.
 */

import type { ParkView } from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { Dialog } from "../../components/Dialog";
import { TextField } from "../../components/TextField";
import { KamasIcon } from "../../fight/shared/resultParts";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import { parseHousePrice } from "../house/HouseSaleDialog";
import styles from "./ParkWindow.module.css";

export interface ParkSaleDialogProps {
  view: ParkView;
  onBuy: () => void;
  onSell: (price: number) => void;
  onClose: () => void;
}

export function ParkSaleDialog({
  view,
  onBuy,
  onSell,
  onClose,
}: ParkSaleDialogProps): ReactElement | null {
  const sale = view.saleDialog;
  const [text, setText] = useState(
    sale !== null && sale.price > 0 ? String(sale.price) : "",
  );
  if (sale === null) return null;
  const selling = view.ownership !== "forSale";
  const price = parseHousePrice(text);
  const invalid = selling && text !== "" && price === null;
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
      title={selling ? t("park.sale.sellTitle") : t("park.sale.buyTitle")}
      confirmLabel={selling ? t("park.sale.sell") : t("park.sale.buy")}
      cancelLabel={t("park.sale.close")}
      confirmDisabled={selling && price === null}
      width={360}
      minHeight={200}
      popupProps={{ "data-testid": "park-sale-dialog" }}
    >
      <p className={styles.saleName}>
        {t("park.sale.name", { map: sale.mapId })}
      </p>
      <p className={styles.sub}>{t("park.size", { size: view.size })}</p>
      {selling ? (
        <div className={styles.priceField}>
          <TextField
            label={t("park.sale.priceLabel")}
            inputMode="numeric"
            autoComplete="off"
            value={text}
            maxLength={13}
            help={t("park.sale.help")}
            error={invalid ? t("park.sale.invalid") : undefined}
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
          <span>{t("park.price")}</span>
          <b data-testid="park-price">{formatNumber(sale.price)}</b>
          <KamasIcon />
        </p>
      )}
    </Dialog>
  );
}

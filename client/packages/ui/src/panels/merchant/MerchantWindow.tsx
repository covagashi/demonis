/**
 * Tiendas del modo mercante (sprint 47, H21; `PlayerShop` y `PlayerShopModifier` del Flash).
 *
 * - Tipo 4 (`ER4|<mercante>`): artículos del mercante con su precio; «Comprar» manda
 *   `EB<guid>|<cant>`. El servidor reenvía la lista tras cada compra.
 * - Tipo 6 (`ER6`): la tienda propia. A la izquierda la bolsa con un precio por objeto y «Poner a
 *   la venta» (`EMO+<guid>|<cant>|<precio>`); a la derecha lo que ya está a la venta con «Retirar»
 *   (`EMO-`). El modo mercante se activa desde el menú del personaje (`Eq`, `EQ`).
 */

import type {
  Intent,
  IntentResult,
  LangData,
  SessionState,
} from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { Button } from "../../components/Button";
import { NumberInput } from "../../components/NumberInput";
import { Window } from "../../components/Window";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import { itemName } from "../inventory/lookup";
import styles from "./MerchantWindow.module.css";

export interface MerchantWindowProps {
  state: SessionState;
  lang: LangData;
  /** Nombre del mercante (tipo 4). */
  sellerName: string;
  onIntent: (intent: Intent) => IntentResult;
  onClose: () => void;
}

function BuyRow({
  entry,
  lang,
  kamas,
  onIntent,
}: {
  entry: NonNullable<NonNullable<SessionState["exchange"]>["merchant"]>[number];
  lang: LangData;
  kamas: number;
  onIntent: (intent: Intent) => IntentResult;
}): ReactElement {
  const [qty, setQty] = useState(1);
  const total = entry.price * qty;
  return (
    <li className={styles.row}>
      <span className={styles.name}>
        {itemName(lang, entry.templateId)}
        <small>
          {t("merchant.unitPrice", { price: formatNumber(entry.price) })} ·{" "}
          {t("merchant.stock", { n: entry.quantity })}
        </small>
      </span>
      <NumberInput
        inline
        value={qty}
        min={1}
        max={entry.quantity}
        onValueChange={(v) => setQty(v ?? 1)}
      />
      <Button
        size="s"
        variant="primary"
        disabled={total > kamas}
        onClick={() =>
          void onIntent({
            type: "buyFromMerchant",
            guid: entry.guid,
            quantity: qty,
          })
        }
      >
        {t("merchant.buy", { price: formatNumber(total) })}
      </Button>
    </li>
  );
}

function SellRow({
  guid,
  templateId,
  quantity,
  lang,
  onIntent,
}: {
  guid: number;
  templateId: number;
  quantity: number;
  lang: LangData;
  onIntent: (intent: Intent) => IntentResult;
}): ReactElement {
  const [qty, setQty] = useState(quantity);
  const [price, setPrice] = useState<number | null>(null);
  return (
    <li className={styles.row}>
      <span className={styles.name}>
        {itemName(lang, templateId)}
        <small>{t("merchant.stock", { n: quantity })}</small>
      </span>
      <NumberInput
        inline
        value={qty}
        min={1}
        max={quantity}
        onValueChange={(v) => setQty(v ?? 1)}
      />
      <NumberInput
        inline
        label={t("merchant.price")}
        value={price}
        min={1}
        onValueChange={setPrice}
      />
      <Button
        size="s"
        disabled={price === null || price < 1}
        onClick={() =>
          price !== null &&
          void onIntent({ type: "sellInStore", guid, quantity: qty, price })
        }
      >
        {t("merchant.sell")}
      </Button>
    </li>
  );
}

export function MerchantWindow({
  state,
  lang,
  sellerName,
  onIntent,
  onClose,
}: MerchantWindowProps): ReactElement | null {
  const exchange = state.exchange;
  if (exchange === null || (exchange.type !== 4 && exchange.type !== 6)) {
    return null;
  }
  const entries = exchange.merchant ?? [];
  const own = exchange.type === 6;
  const onSale = new Set(entries.map((e) => e.guid));
  const bag = [...state.inventory.items.values()].filter(
    (i) => i.position === -1 && !onSale.has(i.guid),
  );
  return (
    <Window
      id="merchant"
      title={
        own ? t("merchant.ownTitle") : t("merchant.title", { name: sellerName })
      }
      width={own ? 860 : 560}
      height={520}
      onClose={onClose}
      footer={
        <div className={styles.footer}>
          <span>
            {t("merchant.kamas", {
              kamas: formatNumber(state.inventory.kamas),
            })}
          </span>
          <Button variant="primary" onClick={onClose}>
            {t("merchant.close")}
          </Button>
        </div>
      }
    >
      <div className={own ? styles.columns : undefined}>
        {own && (
          <section aria-label={t("merchant.bag")}>
            <h5>{t("merchant.bag")}</h5>
            <ul className={styles.list}>
              {bag.map((item) => (
                <SellRow
                  key={item.guid}
                  guid={item.guid}
                  templateId={item.templateId}
                  quantity={item.quantity}
                  lang={lang}
                  onIntent={onIntent}
                />
              ))}
            </ul>
          </section>
        )}
        <section aria-label={own ? t("merchant.onSale") : t("merchant.items")}>
          {own && <h5>{t("merchant.onSale")}</h5>}
          {entries.length === 0 ? (
            <p className={styles.note}>{t("merchant.empty")}</p>
          ) : (
            <ul className={styles.list}>
              {entries.map((entry) =>
                own ? (
                  <li key={entry.guid} className={styles.row}>
                    <span className={styles.name}>
                      {itemName(lang, entry.templateId)}
                      <small>
                        {t("merchant.unitPrice", {
                          price: formatNumber(entry.price),
                        })}{" "}
                        · {t("merchant.stock", { n: entry.quantity })}
                      </small>
                    </span>
                    <Button
                      size="s"
                      onClick={() =>
                        void onIntent({
                          type: "removeFromStore",
                          guid: entry.guid,
                          quantity: entry.quantity,
                        })
                      }
                    >
                      {t("merchant.withdraw")}
                    </Button>
                  </li>
                ) : (
                  <BuyRow
                    key={entry.guid}
                    entry={entry}
                    lang={lang}
                    kamas={state.inventory.kamas}
                    onIntent={onIntent}
                  />
                ),
              )}
            </ul>
          )}
        </section>
      </div>
    </Window>
  );
}

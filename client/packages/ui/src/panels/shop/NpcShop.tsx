/**
 * Tienda de PNJ (sprint 22, T7; maqueta aprobada v14 `22-tienda-pnj`, `fuente/shop/comercio.js`).
 * Pestañas «Comprar» y «Vender»; cada fila lleva icono, nombre, tipo y nivel, precio, cantidad y
 * botón. El `EL` de la tienda no trae precio: compra y venta salen de `prices` (`assets-out/data/item-prices.json`,
 * columna `item_template.prix` del dump del servidor; pregunta 5 del sprint 22), el mismo `prix` que cobra el
 * servidor: `template.getPrice() * qua` (`GameClient.java:3536`; el precio opcional del `EL` es `newPrice` y no
 * se cobra en kamas). El PNJ paga `prix / 10` por unidad (`Player.java:3380`). Una plantilla que no está en
 * `prices` cae al `p` del lang y se marca con «Precio sin confirmar». Sin kamas suficientes el servidor
 * responde `EBE` (`GameClient.java:3539-3540`); el botón se deshabilita antes de enviar.
 *
 * Presentacional: lee el `ExchangeState` de la sesión y solo llama a `onIntent` (`buy`, `sell`).
 */

import {
  describeItemEffects,
  type Intent,
  type IntentResult,
  type ItemEffect,
  type ItemInstance,
  itemLevelOf,
  itemTemplateOf,
  type LangData,
  type SessionState,
  selectBag,
} from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { Button } from "../../components/Button";
import { ItemSlot } from "../../components/ItemSlot";
import { Tabs } from "../../components/Tabs";
import { Tooltip } from "../../components/Tooltip";
import { Window } from "../../components/Window";
import { formatNumber } from "../../format";
import { HudTip } from "../../hud/HudTip";
import { t } from "../../i18n";
import { itemName, itemTypeName } from "../inventory/lookup";
import { showItemSheet } from "../item-sheet/store";
import styles from "./NpcShop.module.css";

export interface NpcShopProps {
  state: SessionState;
  lang: LangData;
  /** `session.do` de la sesión activa. */
  onIntent: (intent: Intent) => IntentResult;
  /** «x» de la ventana: la app envía `leaveExchange`. */
  onClose: () => void;
  /** Nombre del PNJ para el título. */
  npcName?: string;
  /** `prix` del servidor por plantilla; sin él (o sin la plantilla) se usa el `p` del lang. */
  prices?: ItemPrices;
  /** URL del icono de una plantilla; `null` mientras no ha cargado. */
  iconFor?: (templateId: number) => string | null;
}

const MAX_QTY = 999;

/** `prix` por plantilla del servidor (`assets-out/data/item-prices.json`). */
export type ItemPrices = Readonly<Record<string, number>>;

export interface UnitPrice {
  /** Kamas por unidad. */
  price: number;
  /** `false` si la plantilla no está en `prices` y el precio es el `p` del lang. */
  confirmed: boolean;
}

/** `prix` de la plantilla: el del servidor si existe; si no, el `p` del lang (sin confirmar). */
export function priceOf(
  lang: LangData,
  templateId: number,
  prices?: ItemPrices,
): UnitPrice {
  const server = prices?.[String(templateId)];
  if (typeof server === "number" && Number.isFinite(server)) {
    return { price: Math.max(0, server), confirmed: true };
  }
  const p = itemTemplateOf(lang, templateId)?.p;
  return { price: typeof p === "number" && p > 0 ? p : 0, confirmed: false };
}

/** Kamas por unidad al vender a un PNJ: `prix / 10` con división entera. */
export function sellPriceOf(
  lang: LangData,
  templateId: number,
  prices?: ItemPrices,
): UnitPrice {
  const unit = priceOf(lang, templateId, prices);
  return { price: Math.floor(unit.price / 10), confirmed: unit.confirmed };
}

function clampQty(value: number, max: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(Math.max(1, Math.trunc(value)), max);
}

interface RowProps {
  lang: LangData;
  templateId: number;
  subtitle?: string;
  price: number;
  confirmed: boolean;
  quantity: number;
  max: number;
  action: string;
  disabled: boolean;
  reason?: string;
  iconFor: ((templateId: number) => string | null) | undefined;
  /** Efectos del artículo (`EL`, sprint 47 H59); sin ellos, los de la plantilla del lang. */
  effects?: readonly ItemEffect[];
  onQuantity: (quantity: number) => void;
  onAction: () => void;
}

function Row({
  lang,
  templateId,
  subtitle,
  price,
  confirmed,
  quantity,
  max,
  action,
  disabled,
  reason,
  iconFor,
  effects,
  onQuantity,
  onAction,
}: RowProps): ReactElement {
  const described = describeItemEffects(
    { templateId, effects: effects ?? [] },
    lang,
    effects === undefined ? "template" : "instance",
  );
  const name = itemName(lang, templateId);
  const level = itemLevelOf(lang, templateId);
  const type = itemTypeName(lang, templateId);
  const meta = [
    type,
    level === null ? "" : t("panels.shop.level", { level }),
    subtitle ?? "",
  ].filter((part) => part !== "");
  return (
    <li
      className={styles.row}
      onContextMenu={(event) => {
        event.preventDefault();
        showItemSheet({ templateId });
      }}
    >
      <span className={styles.icon}>
        <ItemSlot
          size="s"
          disabled
          item={{
            icon: iconFor?.(templateId) ?? "",
            marker: name.slice(0, 2),
            name,
          }}
        />
      </span>
      <Tooltip
        side="right"
        content={
          <HudTip
            title={name}
            detail={
              described.length === 0 ? (
                meta.join(" · ")
              ) : (
                <>
                  {meta.join(" · ")}
                  {described.map((e, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: efectos en el orden del objeto
                    <span key={i} style={{ display: "block" }}>
                      {e.text}
                    </span>
                  ))}
                </>
              )
            }
          />
        }
      >
        <span className={styles.name} data-testid="shop-item-name">
          <b>{name}</b>
          <small>{meta.join(" · ")}</small>
        </span>
      </Tooltip>
      <b
        className={styles.price}
        {...(confirmed ? {} : { title: t("panels.shop.unconfirmed") })}
      >
        {`${t("panels.shop.price", { n: formatNumber(price) })}${confirmed ? "" : "*"}`}
      </b>
      <input
        className={styles.qty}
        type="number"
        inputMode="numeric"
        min={1}
        max={max}
        value={quantity}
        aria-label={t("panels.shop.quantityOf", { name })}
        onChange={(event) =>
          onQuantity(clampQty(event.target.valueAsNumber, max))
        }
      />
      <Button
        size="s"
        variant="primary"
        disabled={disabled}
        {...(disabled && reason !== undefined ? { title: reason } : {})}
        aria-label={`${action} ${name}`}
        onClick={() => {
          if (!disabled) onAction();
        }}
      >
        {action}
      </Button>
    </li>
  );
}

export function NpcShop({
  state,
  lang,
  onIntent,
  onClose,
  npcName,
  prices,
  iconFor,
}: NpcShopProps): ReactElement {
  const exchange = state.exchange;
  const shop = exchange?.shop;
  const kamas = state.inventory.kamas;
  const [tab, setTab] = useState("buy");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const qty = (key: string): number => quantities[key] ?? 1;
  const setQty = (key: string, value: number): void =>
    setQuantities((prev) => ({ ...prev, [key]: value }));

  const result = exchange?.shopResult;
  const errorText =
    result?.kind === "buyError"
      ? t("panels.shop.buyError")
      : result?.kind === "sellError"
        ? t("panels.shop.sellError")
        : null;

  const bag: ItemInstance[] = selectBag(state, {}, lang);

  const loading = (
    <p className={styles.empty} role="status">
      {t("panels.shop.loading")}
    </p>
  );

  const buyList =
    shop === undefined ? (
      loading
    ) : shop.length === 0 ? (
      <p className={styles.empty}>{t("panels.shop.empty")}</p>
    ) : (
      <ul className={styles.list} aria-label={t("panels.shop.buy")}>
        {shop.map((entry) => {
          const key = `buy:${entry.templateId}`;
          const { price: unit, confirmed } = priceOf(
            lang,
            entry.templateId,
            prices,
          );
          const quantity = qty(key);
          return (
            <Row
              key={key}
              lang={lang}
              templateId={entry.templateId}
              effects={entry.effects}
              price={unit}
              confirmed={confirmed}
              quantity={quantity}
              max={MAX_QTY}
              action={t("panels.shop.buyAction")}
              disabled={unit * quantity > kamas}
              reason={t("panels.shop.noKamas")}
              iconFor={iconFor}
              onQuantity={(value) => setQty(key, value)}
              onAction={() =>
                onIntent({
                  type: "buy",
                  templateId: entry.templateId,
                  quantity,
                })
              }
            />
          );
        })}
      </ul>
    );

  const sellList =
    shop === undefined ? (
      loading
    ) : bag.length === 0 ? (
      <p className={styles.empty}>{t("panels.shop.bagEmpty")}</p>
    ) : (
      <ul className={styles.list} aria-label={t("panels.shop.sell")}>
        {bag.map((item) => {
          const key = `sell:${item.guid}`;
          const quantity = Math.min(qty(key), item.quantity);
          const unit = sellPriceOf(lang, item.templateId, prices);
          return (
            <Row
              key={key}
              lang={lang}
              templateId={item.templateId}
              effects={item.effects}
              subtitle={t("panels.shop.owned", { n: item.quantity })}
              price={unit.price}
              confirmed={unit.confirmed}
              quantity={quantity}
              max={item.quantity}
              action={t("panels.shop.sellAction")}
              disabled={false}
              iconFor={iconFor}
              onQuantity={(value) => setQty(key, value)}
              onAction={() =>
                onIntent({ type: "sell", guid: item.guid, quantity })
              }
            />
          );
        })}
      </ul>
    );

  return (
    <Window
      id="npc-shop"
      title={
        npcName === undefined || npcName === ""
          ? t("panels.shop.title")
          : t("panels.shop.titleOf", { name: npcName })
      }
      width={560}
      height={520}
      initialPosition={{ x: 360, y: 60 }}
      onClose={onClose}
      initialFocus='[role="tab"][aria-selected="true"]'
    >
      <div className={styles.root}>
        {errorText !== null && (
          <p className={styles.error} role="alert" key={result?.count}>
            {errorText}
          </p>
        )}
        <Tabs
          className={styles.tabs ?? ""}
          value={tab}
          onValueChange={setTab}
          items={[
            { value: "buy", label: t("panels.shop.buy"), content: buyList },
            { value: "sell", label: t("panels.shop.sell"), content: sellList },
          ]}
        />
        <p className={styles.purse}>
          {tab === "sell" && <span>{t("panels.shop.sellNote")} · </span>}
          {t("panels.shop.purse")} <b>{formatNumber(kamas)}</b>{" "}
          {t("panels.shop.kamas")}
        </p>
      </div>
    </Window>
  );
}

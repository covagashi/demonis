/**
 * Tienda de Pippop (sprint 42, T3): la tienda de puntos de cuenta (`ECK20`, `EY`, `EYP`;
 * `docs/donaciones.md`). Mismo aspecto que la tienda de PNJ (`panels/shop/NpcShop.tsx`): icono y
 * nombre del objeto, precio, botón. El precio va en puntos, el saldo se ve arriba y todo es
 * apariencia, sin ventaja en el juego. Con saldo negativo (devolución) no se puede comprar.
 *
 * Presentacional: recibe la vista de `selectPointsShop` y solo avisa con `onBuy`, `onSupport` y
 * `onClose` (el host manda `pointsShopBuy`, abre la ventana de apoyo y manda `leaveExchange`).
 */

import {
  canAffordPoints,
  type LangData,
  type PointsShopView,
} from "@dc/game-core";
import type { ReactElement } from "react";

import { Button } from "../../components/Button";
import { ItemSlot } from "../../components/ItemSlot";
import { Window } from "../../components/Window";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import { itemName, itemTypeName } from "../inventory/lookup";
import styles from "./PointsShop.module.css";

export interface PointsShopProps {
  view: PointsShopView;
  lang: LangData;
  /** URL del icono de una plantilla; `null` mientras no ha cargado. */
  iconFor?: (templateId: number) => string | null;
  onBuy: (templateId: number) => void;
  /** «Apoyar a Pippop»: abre la ventana de apoyo. */
  onSupport: () => void;
  onClose: () => void;
}

export function PointsShop({
  view,
  lang,
  iconFor,
  onBuy,
  onSupport,
  onClose,
}: PointsShopProps): ReactElement {
  const { balance, negative } = view;
  const list = !view.loaded ? (
    <p className={styles.empty} role="status">
      {t("panels.pointsShop.loading")}
    </p>
  ) : view.articles.length === 0 ? (
    <p className={styles.empty}>{t("panels.pointsShop.empty")}</p>
  ) : (
    <ul className={styles.list} aria-label={t("panels.pointsShop.articles")}>
      {view.articles.map((article) => {
        const name = itemName(lang, article.templateId);
        const type = itemTypeName(lang, article.templateId);
        const affordable = canAffordPoints(view, article.points);
        const reason = negative
          ? t("panels.pointsShop.negativeShort")
          : t("panels.pointsShop.noPoints");
        return (
          <li
            key={article.templateId}
            className={styles.row}
            data-template={article.templateId}
          >
            <span className={styles.icon}>
              <ItemSlot
                size="s"
                disabled
                item={{
                  icon: iconFor?.(article.templateId) ?? "",
                  marker: name.slice(0, 2),
                  name,
                }}
              />
            </span>
            <span className={styles.name}>
              <b>{name}</b>
              {type !== "" && <small>{type}</small>}
            </span>
            <b className={styles.price}>
              {t("panels.pointsShop.price", {
                n: formatNumber(article.points),
              })}
            </b>
            <Button
              size="s"
              variant="primary"
              disabled={!affordable}
              {...(affordable ? {} : { title: reason })}
              aria-label={`${t("panels.pointsShop.buyAction")} ${name}`}
              onClick={() => {
                if (affordable) onBuy(article.templateId);
              }}
            >
              {t("panels.pointsShop.buyAction")}
            </Button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <Window
      id="points-shop"
      title={t("panels.pointsShop.title")}
      width={560}
      height={560}
      initialPosition={{ x: 360, y: 40 }}
      onClose={onClose}
      initialFocus="button"
      footer={
        <div className={styles.footer}>
          <Button variant="confirm" size="m" onClick={onSupport}>
            {t("panels.pointsShop.support")}
          </Button>
        </div>
      }
    >
      <div className={styles.root}>
        <p className={styles.balance} data-part="balance">
          {t("panels.pointsShop.balance")}{" "}
          <b data-negative={negative || undefined}>
            {balance === null ? "..." : formatNumber(balance)}
          </b>{" "}
          {t("panels.pointsShop.points")}
        </p>
        {negative && (
          <p className={styles.error} role="alert" data-part="negative">
            {t("panels.pointsShop.negative")}
          </p>
        )}
        {view.buyError && (
          <p
            className={styles.error}
            role="alert"
            data-part="buyError"
            key={view.buyErrorCount}
          >
            {t("panels.pointsShop.buyError")}
          </p>
        )}
        <p className={styles.note} data-part="cosmetic">
          {t("panels.pointsShop.cosmetic")}
        </p>
        <div className={styles.scroll}>{list}</div>
      </div>
    </Window>
  );
}

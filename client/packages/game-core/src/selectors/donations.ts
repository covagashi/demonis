/**
 * Selectores de la tienda de puntos y del apoyo (sprint 42). Reglas de compra de
 * `docs/donaciones.md`: con saldo negativo (devolución) no se puede comprar.
 */

import { POINTS_SHOP_EXCHANGE, type SupportInfo } from "../state/donations";
import type { SessionState } from "../state/types";

export interface PointsShopArticle {
  templateId: number;
  points: number;
}

export interface PointsShopView {
  /** Tienda abierta (`ECK20` sin cerrar). */
  open: boolean;
  /** `false` mientras no llegue el `EY`. */
  loaded: boolean;
  articles: readonly PointsShopArticle[];
  /** `null` hasta el primer `EYP`. */
  balance: number | null;
  /** Saldo por debajo de cero: no se puede comprar nada. */
  negative: boolean;
  /** La última compra fue rechazada (`EBE`); cambia `buyErrorCount` con cada rechazo. */
  buyError: boolean;
  buyErrorCount: number;
  support: SupportInfo | null;
}

export function selectPointsShop(state: SessionState): PointsShopView {
  const exchange = state.exchange;
  const d = state.demonis.donations;
  const open =
    exchange !== null &&
    exchange.type === POINTS_SHOP_EXCHANGE &&
    exchange.phase === "open" &&
    exchange.result === undefined;
  const result = open ? exchange.shopResult : undefined;
  return {
    open,
    loaded: d.shop !== null,
    articles: (d.shop ?? []).map((e) => ({
      templateId: e.templateId,
      points: e.points,
    })),
    balance: d.balance,
    negative: d.balance !== null && d.balance < 0,
    buyError: result?.kind === "buyError",
    buyErrorCount: result?.count ?? 0,
    support: d.support,
  };
}

/** Se puede comprar un artículo de `points` con el saldo actual. */
export function canAffordPoints(
  view: Pick<PointsShopView, "balance" | "negative">,
  points: number,
): boolean {
  return view.balance !== null && !view.negative && view.balance >= points;
}

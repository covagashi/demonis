/**
 * Intenciones de la tienda de puntos (sprint 42). `pointsShopOpen` manda el comando de chat
 * `.boutique` (`docs/donaciones.md`; el servidor contesta `ECK20|1`, `EY...` y `EYP`) por la cola
 * de comandos del sprint 27. `pointsShopBuy` es el `EB<plantilla>|<cantidad>` de siempre
 * (`out.exchange.buy`); el cierre es `leaveExchange` (`EV`). El servidor es quien manda: aquí solo
 * se evita provocar un `EBE` seguro (artículo que no está, saldo insuficiente o negativo).
 */

import { out } from "@dc/protocol";

import { POINTS_SHOP_EXCHANGE } from "../state/donations";
import type { SessionState } from "../state/types";
import { runCommandIntent } from "./commands";
import { refuse } from "./login";
import type {
  IntentOutcome,
  PointsShopBuyIntent,
  PointsShopOpenIntent,
} from "./types";

/** Texto del comando, sin `BM*|` ni `|` final. */
export const POINTS_SHOP_COMMAND = ".boutique";
/** Un `.boutique` pendiente sustituye a otro. */
export const POINTS_SHOP_KEY = "donations.boutique";

export function pointsShopOpenIntent(
  state: SessionState,
  _intent: PointsShopOpenIntent,
  now: number,
): IntentOutcome {
  if (state.fight !== null) return refuse(state, "fight");
  if (state.exchange !== null && state.exchange.result === undefined) {
    return refuse(state, "busy");
  }
  return runCommandIntent(
    state,
    { type: "runCommand", text: POINTS_SHOP_COMMAND, key: POINTS_SHOP_KEY },
    now,
  );
}

export function pointsShopBuyIntent(
  state: SessionState,
  intent: PointsShopBuyIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (state.fight !== null) return refuse(state, "fight");
  const exchange = state.exchange;
  if (
    exchange === null ||
    exchange.type !== POINTS_SHOP_EXCHANGE ||
    exchange.phase !== "open" ||
    exchange.result !== undefined
  ) {
    return refuse(state, "invalid");
  }
  const quantity = intent.quantity ?? 1;
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    return refuse(state, "invalid");
  }
  const { shop, balance } = state.demonis.donations;
  const entry = shop?.find((e) => e.templateId === intent.templateId);
  if (entry === undefined) return refuse(state, "notFound");
  if (balance === null || balance < 0 || entry.points * quantity > balance) {
    return refuse(state, "kamas");
  }
  return {
    result: { ok: true },
    state,
    effects: [
      { type: "send", line: out.exchange.buy(intent.templateId, quantity) },
    ],
  };
}

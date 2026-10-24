/**
 * Intenciones del mercadillo (sprint 25 T5). Fuentes relativas a `02-game/src/`: `EHT`, `EHl`, `EHP`,
 * `EHB`, `EHS` (`game/GameClient.java:3530-3740`, modo compra), `EMO+`/`EMO-` (`:4709-4763`, modo
 * venta), `YHV`, `YHM` e `YIS` (`feature/hdv/*`, `object/ItemSetPreview.java`).
 *
 * `lot` es siempre el tamaño del lote en unidades (1, 10 o 100); el emisor lo traduce al código 1,
 * 2 o 3 del protocolo. Las intenciones del modo compra y del modo venta exigen el intercambio
 * correspondiente abierto (`exchange.hdv.info.mode`); las lecturas `Y*` solo exigen estar en el
 * mundo. Una lectura `YHV`/`YHM` dentro de la ventana de 400 ms del servidor se rechaza con
 * `busy`; `YIS` (200 ms) se difiere en vez de rechazarse, porque `hdvSelect` no debe perderla.
 */

import { out } from "@dc/protocol";

import { buildModelIndex } from "../hdv/models";
import { hdvLotIndex, hdvTax, isHdvLot } from "../hdv/rules";
import { EMPTY_LANG, type LangData } from "../lang/types";
import { beginHdvRead } from "../reducers/hdv";
import {
  HDV_BUCKET_OF,
  HDV_BUY_TIMEOUT_MS,
  HDV_PRICE_MAX,
  HDV_SOUL_TYPES,
  HDV_WINDOW_MS,
  type HdvReadClass,
  type HdvState,
  hdvRequestLine,
} from "../state/hdv";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  HdvBuyIntent,
  HdvHistoryPageIntent,
  HdvMarketQueryIntent,
  HdvOpenTypeIntent,
  HdvSalesQueryIntent,
  HdvSearchIntent,
  HdvSelectIntent,
  HdvSellIntent,
  HdvSwitchModeIntent,
  HdvWithdrawIntent,
  IntentFailure,
  IntentOutcome,
} from "./types";

function gate(state: SessionState): IntentFailure | null {
  if (state.phase !== "world" || state.character === null) return "phase";
  if (state.fight !== null) return "fight";
  return null;
}

/** El mercadillo abierto en `mode`, o el motivo del rechazo. */
function open(
  state: SessionState,
  mode: "buy" | "sell",
): { hdv: HdvState } | { fail: IntentFailure } {
  const blocked = gate(state);
  if (blocked !== null) return { fail: blocked };
  const exchange = state.exchange;
  const hdv = exchange?.hdv;
  if (
    exchange === null ||
    hdv === undefined ||
    exchange.phase !== "open" ||
    exchange.result !== undefined ||
    hdv.info.mode !== mode
  ) {
    return { fail: "invalid" };
  }
  return { hdv };
}

function withHdv(state: SessionState, hdv: HdvState): SessionState {
  if (state.exchange === null) return state;
  return { ...state, exchange: { ...state.exchange, hdv } };
}

function sends(
  state: SessionState,
  ...lines: readonly string[]
): IntentOutcome {
  return {
    result: { ok: true },
    state,
    effects: lines.map((line) => ({ type: "send" as const, line })),
  };
}

/** Caja de `YIS` para el modelo `templateId` si hace falta y no hay otra igual en vuelo. */
function planItemSet(
  state: SessionState,
  hdv: HdvState,
  templateId: number,
  now: number,
  lang: LangData,
): { state: SessionState; line: string | null } {
  if (hdv.soulType) return { state, line: null };
  const model = buildModelIndex(lang, []).get(templateId);
  if (model === undefined || model.setId === null) return { state, line: null };
  const demonis = state.demonis.hdv;
  const slot = demonis.itemSet;
  if (slot.status === "loading" && slot.query?.templateId === templateId) {
    return { state, line: null };
  }
  const last = demonis.lastSentAt.yis;
  const windowEnd = last === null ? 0 : last + HDV_WINDOW_MS.yis;
  if (now < windowEnd) {
    // Dentro de los 200 ms del servidor: se difiere y el planificador la envía al vencer.
    const { hdv: next } = beginHdvRead(
      demonis,
      "itemSet",
      { templateId },
      now,
      windowEnd,
    );
    return {
      state: { ...state, demonis: { ...state.demonis, hdv: next } },
      line: null,
    };
  }
  const { hdv: next, reqId } = beginHdvRead(
    demonis,
    "itemSet",
    { templateId },
    now,
  );
  const request = next.itemSet;
  const line = reqId === null ? null : hdvRequestLine("itemSet", request);
  return {
    state: { ...state, demonis: { ...state.demonis, hdv: next } },
    line,
  };
}

/** `EHT<tipo>`: abre una categoría; vacía la selección. */
export function hdvOpenTypeIntent(
  state: SessionState,
  intent: HdvOpenTypeIntent,
  _now: number,
): IntentOutcome {
  const o = open(state, "buy");
  if ("fail" in o) return refuse(state, o.fail);
  const { category } = intent;
  if (!Number.isSafeInteger(category) || !o.hdv.info.types.includes(category)) {
    return refuse(state, "invalid");
  }
  const next: HdvState = {
    ...o.hdv,
    type: category,
    soulType: HDV_SOUL_TYPES.includes(category),
    templates: [],
    selected: null,
    lines: new Map(),
    average: null,
    pendingBuy: null,
    searchFound: null,
    templatesPending: true,
    linesPending: false,
  };
  return sends(withHdv(state, next), out.hdv.types(category));
}

/** `EHl` y `EHP` del modelo (más `YIS` si tiene panoplia): selecciona y vacía la ficha anterior. */
export function hdvSelectIntent(
  state: SessionState,
  intent: HdvSelectIntent,
  now: number,
  lang: LangData = EMPTY_LANG,
): IntentOutcome {
  const o = open(state, "buy");
  if ("fail" in o) return refuse(state, o.fail);
  const { templateId } = intent;
  if (!Number.isSafeInteger(templateId) || templateId < 0) {
    return refuse(state, "invalid");
  }
  if (o.hdv.type === null || !o.hdv.templates.includes(templateId)) {
    return refuse(state, "notFound");
  }
  const next: HdvState = {
    ...o.hdv,
    selected: templateId,
    lines: new Map(),
    average: null,
    linesPending: true,
  };
  const withSel = withHdv(state, next);
  const plan = planItemSet(withSel, next, templateId, now, lang);
  const lines = [out.hdv.lines(templateId), out.hdv.price(templateId)];
  if (plan.line !== null) lines.push(plan.line);
  return sends(plan.state, ...lines);
}

/**
 * `EHB`: compra el lote `lot` de la línea al precio `intent.price` (el confirmado por el jugador).
 * Rechaza sin enviar si falta la línea o el lote, si el precio actual de la línea ya no es el
 * confirmado (`changed`), si ya hay una compra sin responder (caduca a los 5 s) o si las kamas no
 * llegan.
 */
export function hdvBuyIntent(
  state: SessionState,
  intent: HdvBuyIntent,
  now: number,
): IntentOutcome {
  const o = open(state, "buy");
  if ("fail" in o) return refuse(state, o.fail);
  if (!isHdvLot(intent.lot)) return refuse(state, "invalid");
  const line = o.hdv.lines.get(intent.lineId);
  if (line === undefined) return refuse(state, "notFound");
  const price = line.prices[hdvLotIndex(intent.lot)];
  if (price === null || price === undefined) return refuse(state, "invalid");
  if (price !== intent.price) return refuse(state, "changed");
  const pending = o.hdv.pendingBuy;
  if (pending !== null && now - pending.at < HDV_BUY_TIMEOUT_MS) {
    return refuse(state, "busy");
  }
  if (state.inventory.kamas < price) return refuse(state, "kamas");
  const next: HdvState = {
    ...o.hdv,
    pendingBuy: {
      lineId: line.lineId,
      lot: intent.lot,
      price,
      templateId: line.templateId,
      at: now,
    },
    lastMessage: null,
  };
  return sends(
    withHdv(state, next),
    out.hdv.buy(line.lineId, intent.lot, price),
  );
}

/** `EHS<tipo>|<id>`: busca un modelo en su categoría y lo deja seleccionado. */
export function hdvSearchIntent(
  state: SessionState,
  intent: HdvSearchIntent,
  now: number,
  lang: LangData = EMPTY_LANG,
): IntentOutcome {
  const o = open(state, "buy");
  if ("fail" in o) return refuse(state, o.fail);
  const { category, templateId } = intent;
  if (
    !Number.isSafeInteger(category) ||
    !Number.isSafeInteger(templateId) ||
    templateId < 0 ||
    !o.hdv.info.types.includes(category)
  ) {
    return refuse(state, "invalid");
  }
  const next: HdvState = {
    ...o.hdv,
    type: category,
    soulType: HDV_SOUL_TYPES.includes(category),
    templates: [],
    selected: templateId,
    lines: new Map(),
    average: null,
    pendingBuy: null,
    searchFound: null,
    templatesPending: true,
    linesPending: true,
  };
  const withSel = withHdv(state, next);
  const plan = planItemSet(withSel, next, templateId, now, lang);
  const lines = [out.hdv.search(category, templateId)];
  if (plan.line !== null) lines.push(plan.line);
  return sends(plan.state, ...lines);
}

/**
 * `EMO+<guid>|<lote>|<precio>`: pone a la venta `lot` unidades de un objeto del inventario. El
 * lote no puede superar la cantidad de la pila (el servidor cobraría la tasa y callaría), el
 * precio es el del lote (1 a 2 000 000 000), las kamas deben llegar para la tasa y la cuenta no
 * puede tener ya `maxAccountItems` ofertas.
 */
export function hdvSellIntent(
  state: SessionState,
  intent: HdvSellIntent,
  _now: number,
): IntentOutcome {
  const o = open(state, "sell");
  if ("fail" in o) return refuse(state, o.fail);
  const { guid, lot, price } = intent;
  if (!isHdvLot(lot)) return refuse(state, "invalid");
  if (!Number.isSafeInteger(price) || price < 1 || price > HDV_PRICE_MAX) {
    return refuse(state, "invalid");
  }
  const item = state.inventory.items.get(guid);
  if (item === undefined) return refuse(state, "notFound");
  if (item.position !== -1 || lot > item.quantity) {
    return refuse(state, "invalid");
  }
  const listed =
    o.hdv.sell.listed || o.hdv.sell.offers.length > 0
      ? o.hdv.sell.offers
      : o.hdv.sell.session;
  if (listed.length >= o.hdv.info.maxAccountItems) {
    return refuse(state, "limit");
  }
  if (state.inventory.kamas < hdvTax(price, o.hdv.info.tax)) {
    return refuse(state, "kamas");
  }
  return sends(state, out.hdv.sell(guid, lot, price));
}

/**
 * «Modo venta» / «Modo compra»: `ER10` o `ER11` con el mercadillo abierto en el otro modo. El
 * servidor acepta el cambio sin `EV` previo: cierra el intercambio actual con `EV` y abre el nuevo
 * con `ECK10`/`ECK11` (`GameClient.java:5627-5630, 5694-5699`), así que basta un envío.
 */
export function hdvSwitchModeIntent(
  state: SessionState,
  intent: HdvSwitchModeIntent,
  _now: number,
): IntentOutcome {
  const { mode } = intent;
  if (mode !== "buy" && mode !== "sell") return refuse(state, "invalid");
  const o = open(state, mode === "buy" ? "sell" : "buy");
  if ("fail" in o) return refuse(state, o.fail);
  return sends(state, out.hdv.open(mode));
}

/** `EMO-<idOferta>|1`: retira una oferta propia. */
export function hdvWithdrawIntent(
  state: SessionState,
  intent: HdvWithdrawIntent,
  _now: number,
): IntentOutcome {
  const o = open(state, "sell");
  if ("fail" in o) return refuse(state, o.fail);
  const { offerId } = intent;
  if (!Number.isSafeInteger(offerId) || offerId < 0) {
    return refuse(state, "invalid");
  }
  const known = [...o.hdv.sell.offers, ...o.hdv.sell.session].some(
    (offer) => offer.lineId === offerId,
  );
  if (!known) return refuse(state, "notFound");
  return sends(state, out.hdv.withdraw(offerId, 1));
}

/** Lectura `YHV`/`YHM`: rechaza `busy` dentro de la ventana local y envía con `reqId` nuevo. */
function read(
  state: SessionState,
  cls: HdvReadClass,
  query: unknown,
  now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  const demonis = state.demonis.hdv;
  const bucket = HDV_BUCKET_OF[cls];
  const last = demonis.lastSentAt[bucket];
  if (last !== null && now - last < HDV_WINDOW_MS[bucket]) {
    return refuse(state, "busy");
  }
  const { hdv: next } = beginHdvRead(demonis, cls, query, now);
  const line = hdvRequestLine(cls, next[cls]);
  if (line === null) return refuse(state, "invalid");
  return sends({ ...state, demonis: { ...state.demonis, hdv: next } }, line);
}

/** `YHV|<req>|<pág>`: página (0 a 10000) del historial «Mis ventas». */
export function hdvHistoryPageIntent(
  state: SessionState,
  intent: HdvHistoryPageIntent,
  now: number,
): IntentOutcome {
  const { page } = intent;
  if (!Number.isSafeInteger(page) || page < 0 || page > 10_000) {
    return refuse(state, "invalid");
  }
  return read(state, "history", { page }, now);
}

/** `YHM|<req>|H|…`: ventas propias filtradas (página 0 a 83, 1/7/30 días, tipo 0 a 1000). */
export function hdvSalesQueryIntent(
  state: SessionState,
  intent: HdvSalesQueryIntent,
  now: number,
): IntentOutcome {
  const { page, days, itemType, search } = intent;
  try {
    out.hdv.sales(1, page, days, itemType, search);
  } catch {
    return refuse(state, "invalid");
  }
  return read(state, "sales", { page, days, type: itemType, search }, now);
}

/** `YHM|<req>|M|…`: mercado de un modelo (1/7/30 días, origen 0 jugadores, 1 automático, 2 ambos). */
export function hdvMarketQueryIntent(
  state: SessionState,
  intent: HdvMarketQueryIntent,
  now: number,
): IntentOutcome {
  const { templateId, days, source } = intent;
  try {
    out.hdv.market(1, templateId, days, source);
  } catch {
    return refuse(state, "invalid");
  }
  return read(state, "market", { templateId, days, source }, now);
}

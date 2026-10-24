/**
 * Selectores de vista del mercadillo (sprint 25 T5; los usan las ventanas de T6 y T7). Puros:
 * reciben el estado y devuelven datos planos, sin tocar DOM ni lang salvo lo que se les pasa
 * (`ModelIndex`, construido por quien llama con `buildModelIndex(lang, info.types)` y guardado en
 * memoria, porque construirlo en cada render es caro).
 */

import type { HdvLot, ItemEffect, ItemRarity } from "@dc/protocol";

import { type FilterCriteria, filterModels } from "../hdv/filters";
import type { HdvModel, ModelIndex } from "../hdv/models";
import { hdvTax } from "../hdv/rules";
import {
  HDV_BUY_TIMEOUT_MS,
  type HdvHistoryData,
  type HdvItemSetData,
  type HdvMarketData,
  type HdvMessage,
  type HdvReadClass,
  type HdvReadStatus,
  type HdvSalesData,
} from "../state/hdv";
import type { SessionState } from "../state/types";

/** Fila de la lista de modelos de la categoría. */
export interface HdvModelRow {
  id: number;
  /** `null` si el id no es un objeto (almas: es un monstruo; el nombre lo pone quien dibuja). */
  name: string | null;
  level: number | null;
  type: number | null;
  setId: number | null;
  selected: boolean;
}

/** Una oferta de un lote concreto (una línea tiene hasta tres: x1, x10 y x100). */
export interface HdvOfferRow {
  lineId: number;
  lot: HdvLot;
  /** Precio del lote entero. */
  price: number;
  /** Precio por unidad, redondeado hacia arriba (solo para ordenar y mostrar). */
  unitPrice: number;
  /** La más barata de su lote (por precio del lote; empate: `lineId` menor). */
  best: boolean;
  /** Las kamas llegan para comprarla. */
  affordable: boolean;
  /** Es la compra pendiente (`EHB` sin respuesta). */
  pending: boolean;
  /** Efectos de la línea sin `f186`. */
  effects: readonly ItemEffect[];
  rarity: ItemRarity;
  /** Modelo de la línea; en las almas, la piedra de captura. */
  templateId: number;
}

export interface HdvLotGroup {
  lot: HdvLot;
  rows: readonly HdvOfferRow[];
}

export interface HdvItemSetView {
  status: HdvReadStatus;
  /** `null` si no hay panoplia (`none`/`missing`) o aún no ha llegado. */
  data: HdvItemSetData | null;
}

export interface HdvSelectedView {
  templateId: number;
  /** `null` en las almas (id de monstruo) o si el lang no conoce el modelo. */
  model: HdvModel | null;
  average: number | null;
  /** Se pidió `EHl` y aún no ha llegado (la ficha pinta «cargando», no «sin ofertas»). */
  loadingLines: boolean;
  /** Grupos x1, x10 y x100 (siempre los tres, a veces vacíos). */
  groups: readonly HdvLotGroup[];
  /** Panoplia del modelo (pestaña «Panoplia»); `null` si no se ha pedido. */
  itemSet: HdvItemSetView | null;
}

export interface HdvBuyView {
  mode: "buy";
  /** Tasa en porcentaje, tipos de la categoría, nivel y máximos (`ECK11`). */
  tax: number;
  levelMax: number;
  sellHours: number;
  categories: readonly number[];
  type: number | null;
  soulType: boolean;
  /** Modelos de la categoría tras aplicar los filtros (orden de `filterModels`). */
  models: readonly HdvModelRow[];
  /** Modelos de la categoría sin filtrar. */
  totalModels: number;
  /** Se pidió una categoría (`EHT`/`EHS`) y su `EHL` aún no ha llegado. */
  loadingModels: boolean;
  selected: HdvSelectedView | null;
  kamas: number;
  /** Hay una compra sin responder (y no ha caducado). */
  buyPending: boolean;
  lastMessage: HdvMessage | null;
  /** Resultado de la última búsqueda `EHS`; `null` si no hay. */
  searchFound: boolean | null;
}

export interface HdvSellRow {
  lineId: number;
  lot: HdvLot;
  templateId: number;
  name: string | null;
  effects: readonly ItemEffect[];
  rarity: ItemRarity;
  /** Precio del lote. */
  price: number;
  hours: number;
}

export interface HdvSellView {
  mode: "sell";
  tax: number;
  maxOffers: number;
  sellHours: number;
  offers: readonly HdvSellRow[];
  /** `server` si vienen del `EL` del servidor; `session` si son las puestas en esta sesión. */
  source: "server" | "session";
  /** Ya hay tantas ofertas como `maxOffers`. */
  full: boolean;
  kamas: number;
  lastMessage: HdvMessage | null;
}

function modelRow(
  model: HdvModel | undefined,
  id: number,
  selected: number | null,
): HdvModelRow {
  return {
    id,
    name: model?.name ?? null,
    level: model?.level ?? null,
    type: model?.type ?? null,
    setId: model?.setId ?? null,
    selected: id === selected,
  };
}

/** Compra pendiente de respuesta y aún no caducada (`HDV_BUY_TIMEOUT_MS`). */
export function isHdvBuyPending(state: SessionState, now: number): boolean {
  const pending = state.exchange?.hdv?.pendingBuy;
  return pending != null && now - pending.at < HDV_BUY_TIMEOUT_MS;
}

function selectedView(
  state: SessionState,
  index: ModelIndex,
  now: number,
): HdvSelectedView | null {
  const hdv = state.exchange?.hdv;
  if (hdv === undefined || hdv.selected === null) return null;
  const templateId = hdv.selected;
  const kamas = state.inventory.kamas;
  const pending = isHdvBuyPending(state, now) ? hdv.pendingBuy : null;
  const lots: readonly HdvLot[] = [1, 10, 100];
  const groups: HdvLotGroup[] = lots.map((lot, i) => {
    const rows: HdvOfferRow[] = [];
    for (const line of hdv.lines.values()) {
      const price = line.prices[i];
      if (price === null || price === undefined) continue;
      rows.push({
        lineId: line.lineId,
        lot,
        price,
        unitPrice: Math.ceil(price / lot),
        best: false,
        affordable: kamas >= price,
        pending: pending?.lineId === line.lineId && pending.lot === lot,
        effects: line.effects,
        rarity: line.rarity,
        templateId: line.templateId,
      });
    }
    rows.sort((a, b) => a.price - b.price || a.lineId - b.lineId);
    const first = rows[0];
    if (first !== undefined) rows[0] = { ...first, best: true };
    return { lot, rows };
  });
  const slot = state.demonis.hdv.itemSet;
  const cached = state.demonis.hdv.itemSets.get(templateId);
  let itemSet: HdvItemSetView | null = null;
  if (cached !== undefined) {
    itemSet = {
      status: cached === "none" || cached === "missing" ? cached : "ok",
      data: typeof cached === "string" ? null : cached,
    };
  } else if (slot.query?.templateId === templateId) {
    itemSet = { status: slot.status, data: null };
  }
  return {
    templateId,
    model: hdv.soulType ? null : (index.get(templateId) ?? null),
    average: hdv.average,
    loadingLines: hdv.linesPending,
    groups,
    itemSet,
  };
}

/**
 * Vista del modo compra: lista de modelos filtrada con `filterModels`, ficha del seleccionado con
 * sus ofertas agrupadas por lote, kamas y avisos. `null` si no hay un mercadillo en modo compra
 * abierto. En las almas (`soulType`) la lista no se filtra (los ids son monstruos, no objetos).
 * `now` es el reloj de la sesión (solo decide si una compra sin respuesta ha caducado).
 */
export function selectHdvBuyView(
  state: SessionState,
  index: ModelIndex,
  criteria: FilterCriteria,
  now: number,
): HdvBuyView | null {
  const hdv = state.exchange?.hdv;
  if (hdv === undefined || hdv.info.mode !== "buy") return null;
  const models: HdvModelRow[] = hdv.soulType
    ? hdv.templates.map((id) => modelRow(undefined, id, hdv.selected))
    : filterModels(index, hdv.templates, criteria).map((m) =>
        modelRow(m, m.id, hdv.selected),
      );
  return {
    mode: "buy",
    tax: hdv.info.tax,
    levelMax: hdv.info.levelMax,
    sellHours: hdv.info.sellHours,
    categories: hdv.info.types,
    type: hdv.type,
    soulType: hdv.soulType,
    models,
    totalModels: hdv.templates.length,
    loadingModels: hdv.templatesPending,
    selected: selectedView(state, index, now),
    kamas: state.inventory.kamas,
    buyPending: isHdvBuyPending(state, now),
    lastMessage: hdv.lastMessage,
    searchFound: hdv.searchFound,
  };
}

/**
 * Vista del modo venta: ofertas propias del `EL` del servidor. Solo si todavía no ha llegado ningún `EL`
 * (`listed` falso) y no hay ofertas, cae a las puestas en esta sesión por `EmK+` (respaldo heredado del
 * Kotlin anterior a 91cc0460, que mandaba `EL` vacío siempre).
 */
export function selectHdvSellView(
  state: SessionState,
  index: ModelIndex,
): HdvSellView | null {
  const hdv = state.exchange?.hdv;
  if (hdv === undefined || hdv.info.mode !== "sell") return null;
  const fromServer = hdv.sell.listed || hdv.sell.offers.length > 0;
  const source = fromServer ? hdv.sell.offers : hdv.sell.session;
  const offers: HdvSellRow[] = source.map((o) => ({
    lineId: o.lineId,
    lot: o.lot,
    templateId: o.templateId,
    name: index.get(o.templateId)?.name ?? null,
    effects: o.effects,
    rarity: o.rarity,
    price: o.price,
    hours: o.hours,
  }));
  return {
    mode: "sell",
    tax: hdv.info.tax,
    maxOffers: hdv.info.maxAccountItems,
    sellHours: hdv.info.sellHours,
    offers,
    source: fromServer ? "server" : "session",
    full: offers.length >= hdv.info.maxAccountItems,
    kamas: state.inventory.kamas,
    lastMessage: hdv.lastMessage,
  };
}

/** Tasa que costaría vender un lote a `price` en el HDV abierto (0 si no hay ninguno). */
export function hdvTaxPreview(state: SessionState, price: number): number {
  const info = state.exchange?.hdv?.info;
  return info === undefined ? 0 : hdvTax(price, info.tax);
}

/** Estado de una lectura de Demonis para la ventana de «Mis ventas» o «Estadísticas». */
export interface HdvReadView<D> {
  status: HdvReadStatus;
  /** Hay una petición sin respuesta (incluido un reintento o una diferida). */
  loading: boolean;
  /** Última respuesta `ok`; se conserva mientras llega la siguiente. */
  data: D | null;
}

function readView<D>(state: SessionState, cls: HdvReadClass): HdvReadView<D> {
  const slot = state.demonis.hdv[cls];
  return {
    status: slot.status,
    loading: slot.status === "loading" || slot.dueAt !== null,
    data: slot.data as D | null,
  };
}

/** «Mis ventas» (`YHV`). */
export function selectHdvHistory(
  state: SessionState,
): HdvReadView<HdvHistoryData> {
  return readView(state, "history");
}

/** «Estadísticas»: ventas propias filtradas (`YHM … H`) y mercado del modelo (`YHM … M`). */
export function selectHdvStats(state: SessionState): {
  sales: HdvReadView<HdvSalesData>;
  market: HdvReadView<HdvMarketData>;
} {
  return {
    sales: readView(state, "sales"),
    market: readView(state, "market"),
  };
}

/**
 * Estado del mercadillo (sprint 25 T5). Datos planos; reducers en `reducers/hdv.ts`, intenciones
 * en `intents/hdv.ts` y selectores de vista en `selectors/hdv.ts`. Formatos y fuentes Java en
 * `packages/protocol/src/packets/hdv.ts` y en `sprints/reports/sprint-25-t1.md`.
 *
 * Dos partes:
 * - `ExchangeState.hdv: HdvState`: existe solo mientras el intercambio de tipo 10 (venta) u 11
 *   (compra) está abierto (`ECK10`/`ECK11`) y desaparece con él.
 * - `DemonisState.hdv: DemonisHdvState`: lecturas de Demonis (`YHV`, `YHM`, `YIS`) correladas por
 *   `reqId`; viven toda la sesión.
 */

import {
  type HdvInfo,
  type HdvLine,
  type HdvLot,
  type HdvMarketBucket,
  type HdvOffer,
  type HdvSaleRow,
  type ItemSetTier,
  out,
} from "@dc/protocol";

/** Línea de la lista de ofertas del modelo seleccionado (`EHl`/`EHm+`). */
export type HdvLineView = HdvLine;

/** Oferta propia en modo venta (`EL`/`EmK+`). */
export type HdvOfferView = HdvOffer;

/** Tipos de «almas llenas»: `EHL`/`EHl`/`EHP`/`EHS` usan ids de monstruo (`AutoHdvRules.java:88`). */
export const HDV_SOUL_TYPES: readonly number[] = [85, 124, 125];

/** Una compra sin respuesta caduca a los 5 s (el servidor puede contestar solo con un `cs`). */
export const HDV_BUY_TIMEOUT_MS = 5_000;

/** Ventanas mínimas entre dos lecturas, en el servidor (`HdvHistoryProtocol.java:20`, etc.). */
export const HDV_HISTORY_WINDOW_MS = 400;
export const HDV_MARKET_WINDOW_MS = 400;
export const HDV_ITEMSET_WINDOW_MS = 200;

/** Precio máximo de un lote al vender (`Rs`/`EMO+`: 1 a 2 000 000 000). */
export const HDV_PRICE_MAX = 2_000_000_000;

/** Compra pendiente de respuesta (`EHB` enviado). */
export interface HdvPendingBuy {
  lineId: number;
  lot: HdvLot;
  /** Precio del lote tomado de la línea. */
  price: number;
  /** Modelo de la línea (en almas, la piedra). */
  templateId: number;
  /** `now` del envío (reloj de la sesión). */
  at: number;
}

/**
 * Último aviso `Im` del HDV: `bought` (`Im068`), `buyError` (`Im172`), `noKamas` (`Im176`, no
 * llegan las kamas para la tasa), `maxOffers` (`Im058`), `sold` (`Im065`, venta a un comprador).
 */
export type HdvMessage =
  | "bought"
  | "buyError"
  | "noKamas"
  | "maxOffers"
  | "sold";

/** Modo venta: ofertas propias. */
export interface HdvSellState {
  /** Última lista `EL` del servidor, con `EmK+`/`EmK-` aplicados después. */
  offers: readonly HdvOfferView[];
  /** Se ha recibido algún `EL`. */
  listed: boolean;
  /**
   * Ofertas puestas en esta sesión según `EmK+` (se quitan con `EmK-` del mismo `lineId`).
   * El servidor Kotlin manda `EL` vacío y `lineId` 0 (`docs/server-issues.md`); mientras
   * `offers` esté vacío, la vista usa esta lista.
   */
  session: readonly HdvOfferView[];
}

export interface HdvState {
  info: HdvInfo;
  /** Categoría abierta con `EHT`; `null` si no hay. */
  type: number | null;
  /**
   * La categoría es de almas (`HDV_SOUL_TYPES`): `templates` y `selected` son ids de monstruo y
   * el `templateId` de cada línea es la piedra de captura, no el monstruo.
   */
  soulType: boolean;
  /** Última `EHL` de la categoría abierta. */
  templates: readonly number[];
  selected: number | null;
  lines: ReadonlyMap<number, HdvLineView>;
  /** Último `EHP` del modelo seleccionado. */
  average: number | null;
  pendingBuy: HdvPendingBuy | null;
  lastMessage: HdvMessage | null;
  /** Resultado de la última búsqueda `EHS` (`null` mientras no haya respuesta). */
  searchFound: boolean | null;
  /**
   * Se ha pedido una categoría (`EHT` o `EHS`) y aún no ha llegado su `EHL` (ni un `EHS` sin
   * resultado): la ventana pinta la lista cargando y no «categoría vacía» (sprint 25 T6).
   */
  templatesPending: boolean;
  /** Se ha seleccionado un modelo y aún no ha llegado su `EHl` (ni `EHM-`): ofertas cargando. */
  linesPending: boolean;
  sell: HdvSellState;
}

export function createHdvState(info: HdvInfo): HdvState {
  return {
    info,
    type: null,
    soulType: false,
    templates: [],
    selected: null,
    lines: new Map(),
    average: null,
    pendingBuy: null,
    lastMessage: null,
    searchFound: null,
    templatesPending: false,
    linesPending: false,
    sell: { offers: [], listed: false, session: [] },
  };
}

// --- Lecturas de Demonis (YHV, YHM, YIS) ------------------------------------------------------

export type HdvReadClass = "history" | "sales" | "market" | "itemSet";

/** Ventana de limitación en el servidor de cada clase (YHV, YHM y YIS tienen cada una la suya). */
export type HdvRateBucket = "yhv" | "yhm" | "yis";

export const HDV_BUCKET_OF: Readonly<Record<HdvReadClass, HdvRateBucket>> = {
  history: "yhv",
  sales: "yhm",
  market: "yhm",
  itemSet: "yis",
};

export const HDV_WINDOW_MS: Readonly<Record<HdvRateBucket, number>> = {
  yhv: HDV_HISTORY_WINDOW_MS,
  yhm: HDV_MARKET_WINDOW_MS,
  yis: HDV_ITEMSET_WINDOW_MS,
};

/**
 * Estado de una lectura. `loading` desde que se pide hasta que llega la respuesta del último
 * `reqId`; `busy`/`invalid`/`unavailable` vienen del servidor; `none`/`missing` solo en `YIS`.
 */
export type HdvReadStatus =
  | "idle"
  | "loading"
  | "ok"
  | "busy"
  | "invalid"
  | "unavailable"
  | "none"
  | "missing";

export interface HdvReadSlot<Q, D> {
  /** Último `reqId` pedido de esta clase; las respuestas con otro se descartan. */
  reqId: number | null;
  query: Q | null;
  status: HdvReadStatus;
  /** Última respuesta `ok` aceptada (se conserva mientras llega la siguiente). */
  data: D | null;
  /** `now` del último envío o intento de esta clase. */
  sentAt: number | null;
  /** Ya se reintentó tras un `busy` (solo se reintenta una vez). */
  retried: boolean;
  /** Cuándo reintentar (tras `busy`) o enviar la petición diferida (`YIS`); `null` = nada. */
  dueAt: number | null;
  /** El planificador debe enviar la petición de `reqId` (ya reservado) y avisar con `hdv.sent`. */
  resend: boolean;
}

export interface HdvHistoryQuery {
  page: number;
}
export interface HdvHistoryData {
  page: number;
  since: number;
  more: boolean;
  rows: readonly HdvSaleRow[];
}
export interface HdvSalesQuery {
  page: number;
  days: number;
  type: number;
  search: string;
}
export interface HdvSalesData {
  since: number;
  more: boolean;
  rows: readonly HdvSaleRow[];
  sales: number;
  units: number;
  kamas: number;
}
export interface HdvMarketQuery {
  templateId: number;
  days: number;
  source: number;
}
export interface HdvMarketData {
  since: number;
  until: number;
  buckets: readonly HdvMarketBucket[];
}
export interface HdvItemSetQuery {
  templateId: number;
}
/** Respuesta `YIS ok`. */
export interface HdvItemSetData {
  templateId: number;
  requestedSet: number;
  effectiveSet: number;
  active: number;
  mixed: boolean;
  tiers: readonly ItemSetTier[];
  conditional: readonly ItemSetTier[];
}

export interface DemonisHdvState {
  /** Próximo `reqId` (contador por sesión desde 1). */
  nextReqId: number;
  history: HdvReadSlot<HdvHistoryQuery, HdvHistoryData>;
  sales: HdvReadSlot<HdvSalesQuery, HdvSalesData>;
  market: HdvReadSlot<HdvMarketQuery, HdvMarketData>;
  itemSet: HdvReadSlot<HdvItemSetQuery, HdvItemSetData>;
  /**
   * Panoplias ya resueltas por modelo (`YIS ok`, o `"none"`/`"missing"`): evita volver a
   * preguntar al seleccionar otra vez el mismo modelo.
   */
  itemSets: ReadonlyMap<number, HdvItemSetData | "none" | "missing">;
  /** `now` del último envío de cada ventana del servidor. */
  lastSentAt: Readonly<Record<HdvRateBucket, number | null>>;
}

function emptySlot<Q, D>(): HdvReadSlot<Q, D> {
  return {
    reqId: null,
    query: null,
    status: "idle",
    data: null,
    sentAt: null,
    retried: false,
    dueAt: null,
    resend: false,
  };
}

export function createDemonisHdvState(): DemonisHdvState {
  return {
    nextReqId: 1,
    history: emptySlot(),
    sales: emptySlot(),
    market: emptySlot(),
    itemSet: emptySlot(),
    itemSets: new Map(),
    lastSentAt: { yhv: null, yhm: null, yis: null },
  };
}

/** Línea de petición de un slot con `reqId` reservado (para el primer envío y el reintento). */
export function hdvRequestLine(
  cls: HdvReadClass,
  slot: HdvReadSlot<unknown, unknown>,
): string | null {
  if (slot.reqId === null || slot.query === null) return null;
  const reqId = slot.reqId;
  try {
    switch (cls) {
      case "history": {
        const q = slot.query as HdvHistoryQuery;
        return out.hdv.history(reqId, q.page);
      }
      case "sales": {
        const q = slot.query as HdvSalesQuery;
        return out.hdv.sales(reqId, q.page, q.days, q.type, q.search);
      }
      case "market": {
        const q = slot.query as HdvMarketQuery;
        return out.hdv.market(reqId, q.templateId, q.days, q.source);
      }
      case "itemSet": {
        const q = slot.query as HdvItemSetQuery;
        return out.hdv.itemSet(reqId, q.templateId);
      }
    }
  } catch {
    return null;
  }
}

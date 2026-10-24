/**
 * Reducers del mercadillo (sprint 25 T5): paquetes `EH*`, `EL` y `EmK±` sobre
 * `SessionState.exchange.hdv`, y `YHV`/`YHM`/`YIS` sobre `SessionState.demonis.hdv` con la
 * correlación por `reqId` (solo vale la respuesta del último `reqId` pedido de cada clase).
 * Formatos en `packages/protocol/src/packets/hdv.ts`.
 */

import type { InfoEntry, PacketOf } from "@dc/protocol";

import {
  type DemonisHdvState,
  HDV_BUCKET_OF,
  HDV_SOUL_TYPES,
  HDV_WINDOW_MS,
  type HdvLineView,
  type HdvMessage,
  type HdvOfferView,
  type HdvReadClass,
  type HdvReadSlot,
  type HdvState,
} from "../state/hdv";
import type { SessionState } from "../state/types";

// --- Helpers ---------------------------------------------------------------------------------

function withHdv(
  state: SessionState,
  change: (hdv: HdvState) => HdvState,
): SessionState {
  const exchange = state.exchange;
  const hdv = exchange?.hdv;
  if (exchange === null || hdv === undefined) return state;
  const next = change(hdv);
  return next === hdv
    ? state
    : { ...state, exchange: { ...exchange, hdv: next } };
}

/** `type` y `soulType` de una categoría recién abierta (la fija la intención `hdvOpenType`). */
export function isSoulType(type: number | null): boolean {
  return type !== null && HDV_SOUL_TYPES.includes(type);
}

/** Estado tras `EHL`: solo vale si la categoría es la abierta (o si aún no hay ninguna). */
export function reduceHdvTemplates(
  state: SessionState,
  packet: PacketOf<"exchange.hdvTemplates">,
): SessionState {
  return withHdv(state, (hdv) => {
    if (hdv.type !== null && hdv.type !== packet.type) return hdv;
    return {
      ...hdv,
      type: packet.type,
      soulType: isSoulType(packet.type),
      templates: packet.templates,
      templatesPending: false,
    };
  });
}

/** `EHl`: solo se aplica si es del modelo seleccionado; las respuestas viejas se ignoran. */
export function reduceHdvLines(
  state: SessionState,
  packet: PacketOf<"exchange.hdvLines">,
): SessionState {
  return withHdv(state, (hdv) => {
    if (packet.templateId === null || packet.templateId !== hdv.selected) {
      return hdv;
    }
    const lines = new Map<number, HdvLineView>();
    for (const line of packet.lines) lines.set(line.lineId, line);
    return { ...hdv, lines, linesPending: false };
  });
}

/** `EHP`: precio medio del modelo seleccionado. */
export function reduceHdvPrice(
  state: SessionState,
  packet: PacketOf<"exchange.hdvPrice">,
): SessionState {
  return withHdv(state, (hdv) =>
    packet.templateId === hdv.selected
      ? { ...hdv, average: packet.average }
      : hdv,
  );
}

/**
 * `EHm`: `-` quita la línea (y cierra la compra pendiente de esa línea), `+` la pone o la
 * sustituye. En las almas el `templateId` de la línea es la piedra, así que no se compara con
 * `selected`; en el resto, una línea de otro modelo se ignora.
 */
export function reduceHdvLineUpdate(
  state: SessionState,
  packet: PacketOf<"exchange.hdvLineUpdate">,
): SessionState {
  return withHdv(state, (hdv) => {
    if (packet.op === "-") {
      const lines = new Map(hdv.lines);
      lines.delete(packet.lineId);
      const bought = hdv.pendingBuy?.lineId === packet.lineId;
      return {
        ...hdv,
        lines,
        pendingBuy: bought ? null : hdv.pendingBuy,
      };
    }
    if (!hdv.soulType && packet.line.templateId !== hdv.selected) return hdv;
    const lines = new Map(hdv.lines);
    lines.set(packet.line.lineId, packet.line);
    return { ...hdv, lines };
  });
}

/** `EHM±`: `-` quita el modelo de la lista; si era el seleccionado, vacía su ficha. */
export function reduceHdvTemplateUpdate(
  state: SessionState,
  packet: PacketOf<"exchange.hdvTemplateUpdate">,
): SessionState {
  return withHdv(state, (hdv) => {
    const id = packet.templateId;
    if (packet.op === "+") {
      return hdv.templates.includes(id)
        ? hdv
        : { ...hdv, templates: [...hdv.templates, id] };
    }
    const templates = hdv.templates.filter((t) => t !== id);
    if (id !== hdv.selected) {
      return templates.length === hdv.templates.length
        ? hdv
        : { ...hdv, templates };
    }
    return {
      ...hdv,
      templates,
      selected: null,
      lines: new Map(),
      average: null,
      linesPending: false,
    };
  });
}

/** `EHSK` o `EHS`. */
export function reduceHdvSearch(
  state: SessionState,
  packet: PacketOf<"exchange.hdvSearch">,
): SessionState {
  // `EHS` sin resultado no trae `EHL` ni `EHl`: la lista y las ofertas dejan de cargar.
  return withHdv(state, (hdv) =>
    packet.found
      ? { ...hdv, searchFound: true }
      : {
          ...hdv,
          searchFound: false,
          templatesPending: false,
          linesPending: false,
        },
  );
}

/** `EL` del modo venta: la lista completa de ofertas propias. */
export function reduceHdvOffers(
  state: SessionState,
  packet: PacketOf<"exchange.hdvOffers">,
): SessionState {
  return withHdv(state, (hdv) => ({
    ...hdv,
    sell: { ...hdv.sell, offers: packet.offers, listed: true },
  }));
}

function upsertOffer(
  list: readonly HdvOfferView[],
  offer: HdvOfferView,
): HdvOfferView[] {
  return [...list.filter((o) => o.lineId !== offer.lineId), offer];
}

/**
 * `EmK+`: la oferta recién puesta. Se añade a `session` siempre y a `offers` (sustituyendo la de
 * su `lineId`); el `EL` que la sigue en el Java correcto sustituirá `offers` entera.
 */
export function reduceHdvOfferAdded(
  state: SessionState,
  packet: PacketOf<"exchange.hdvOfferAdded">,
): SessionState {
  return withHdv(state, (hdv) => ({
    ...hdv,
    sell: {
      ...hdv.sell,
      offers: upsertOffer(hdv.sell.offers, packet.offer),
      // Con el `lineId` 0 constante del Kotlin no se puede distinguir una oferta de otra: se
      // conservan todas las de la sesión.
      session: [...hdv.sell.session, packet.offer],
    },
  }));
}

/** `EmK-`: retira la oferta (y una de la sesión con ese `lineId`). */
export function reduceHdvOfferRemoved(
  state: SessionState,
  packet: PacketOf<"exchange.hdvOfferRemoved">,
): SessionState {
  return withHdv(state, (hdv) => {
    const at = hdv.sell.session.findIndex((o) => o.lineId === packet.offerId);
    const session =
      at === -1
        ? hdv.sell.session
        : hdv.sell.session.filter((_, i) => i !== at);
    return {
      ...hdv,
      sell: {
        ...hdv.sell,
        offers: hdv.sell.offers.filter((o) => o.lineId !== packet.offerId),
        session,
      },
    };
  });
}

// Im068 comprado, Im172 error de compra, Im176 sin kamas para la tasa, Im058 máximo de ofertas,
// Im065 venta a un comprador (GameClient.java:3610-3619,4781-4788; HdvSaleRuntime.notifySale).
function messageOf(entry: InfoEntry): HdvMessage | null {
  if (entry.type === 0 && entry.id === 68) return "bought";
  if (entry.type === 1 && entry.id === 72) return "buyError";
  if (entry.type === 1 && entry.id === 76) return "noKamas";
  if (entry.type === 0 && entry.id === 58) return "maxOffers";
  if (entry.type === 0 && entry.id === 65) return "sold";
  return null;
}

/** `Im` del HDV: deja el último aviso y cierra la compra pendiente. */
export function reduceHdvInfo(
  state: SessionState,
  packet: PacketOf<"info.message">,
): SessionState {
  return withHdv(state, (hdv) => {
    let next = hdv;
    for (const entry of packet.entries) {
      const message = messageOf(entry);
      if (message === null) continue;
      const closesBuy = message === "bought" || message === "buyError";
      next = {
        ...next,
        lastMessage: message,
        pendingBuy: closesBuy ? null : next.pendingBuy,
      };
    }
    return next;
  });
}

// --- Lecturas de Demonis ---------------------------------------------------------------------

function withDemonis(
  state: SessionState,
  change: (hdv: DemonisHdvState) => DemonisHdvState,
): SessionState {
  const hdv = state.demonis.hdv;
  const next = change(hdv);
  return next === hdv
    ? state
    : { ...state, demonis: { ...state.demonis, hdv: next } };
}

function slotOf(hdv: DemonisHdvState, cls: HdvReadClass) {
  return hdv[cls] as HdvReadSlot<unknown, unknown>;
}

function setSlot(
  hdv: DemonisHdvState,
  cls: HdvReadClass,
  slot: HdvReadSlot<unknown, unknown>,
): DemonisHdvState {
  return { ...hdv, [cls]: slot };
}

/**
 * Reserva un `reqId` para la lectura `cls` y la deja `loading`: el llamador envía la línea. Con
 * `deferUntil` no envía ahora: deja la petición para el planificador (`hdv.retryDue` en esa
 * hora) y no reserva `reqId` aún.
 */
export function beginHdvRead(
  hdv: DemonisHdvState,
  cls: HdvReadClass,
  query: unknown,
  now: number,
  deferUntil: number | null = null,
): { hdv: DemonisHdvState; reqId: number | null } {
  const old = slotOf(hdv, cls);
  const bucket = HDV_BUCKET_OF[cls];
  if (deferUntil !== null) {
    return {
      hdv: setSlot(hdv, cls, {
        ...old,
        reqId: null,
        query,
        status: "loading",
        retried: false,
        dueAt: deferUntil,
        resend: false,
      }),
      reqId: null,
    };
  }
  const reqId = hdv.nextReqId;
  const next = setSlot(hdv, cls, {
    ...old,
    reqId,
    query,
    status: "loading",
    sentAt: now,
    retried: false,
    dueAt: null,
    resend: false,
  });
  return {
    hdv: {
      ...next,
      nextReqId: reqId + 1,
      lastSentAt: { ...hdv.lastSentAt, [bucket]: now },
    },
    reqId,
  };
}

/** Respuesta con `busy`: se reintenta una sola vez pasada la ventana; después queda `busy`. */
function busySlot(
  slot: HdvReadSlot<unknown, unknown>,
  cls: HdvReadClass,
  now: number,
): HdvReadSlot<unknown, unknown> {
  const retry = !slot.retried;
  return {
    ...slot,
    status: "busy",
    dueAt: retry ? now + HDV_WINDOW_MS[HDV_BUCKET_OF[cls]] : null,
  };
}

export function reduceHdvHistory(
  state: SessionState,
  packet: PacketOf<"demonis.hdvHistory">,
  now: number,
): SessionState {
  return withDemonis(state, (hdv) => {
    const slot = slotOf(hdv, "history");
    if (slot.reqId === null || slot.reqId !== packet.reqId) return hdv;
    if (packet.status === "busy") {
      return setSlot(hdv, "history", busySlot(slot, "history", now));
    }
    if (
      packet.status === "ok" &&
      packet.since !== undefined &&
      packet.more !== undefined &&
      packet.rows !== undefined
    ) {
      return setSlot(hdv, "history", {
        ...slot,
        status: "ok",
        dueAt: null,
        data: {
          page: packet.page,
          since: packet.since,
          more: packet.more,
          rows: packet.rows,
        },
      });
    }
    return setSlot(hdv, "history", {
      ...slot,
      status: packet.status,
      dueAt: null,
    });
  });
}

export function reduceHdvMarket(
  state: SessionState,
  packet: PacketOf<"demonis.hdvMarket">,
  now: number,
): SessionState {
  const cls: HdvReadClass = packet.mode === "H" ? "sales" : "market";
  return withDemonis(state, (hdv) => {
    const slot = slotOf(hdv, cls);
    if (slot.reqId === null || slot.reqId !== packet.reqId) return hdv;
    if (packet.status === "busy") {
      return setSlot(hdv, cls, busySlot(slot, cls, now));
    }
    if (packet.status !== "ok") {
      return setSlot(hdv, cls, { ...slot, status: packet.status, dueAt: null });
    }
    if (
      packet.mode === "H" &&
      packet.since !== undefined &&
      packet.more !== undefined &&
      packet.rows !== undefined &&
      packet.sales !== undefined &&
      packet.units !== undefined &&
      packet.kamas !== undefined
    ) {
      return setSlot(hdv, cls, {
        ...slot,
        status: "ok",
        dueAt: null,
        data: {
          since: packet.since,
          more: packet.more,
          rows: packet.rows,
          sales: packet.sales,
          units: packet.units,
          kamas: packet.kamas,
        },
      });
    }
    if (
      packet.mode === "M" &&
      packet.since !== undefined &&
      packet.until !== undefined &&
      packet.buckets !== undefined
    ) {
      return setSlot(hdv, cls, {
        ...slot,
        status: "ok",
        dueAt: null,
        data: {
          since: packet.since,
          until: packet.until,
          buckets: packet.buckets,
        },
      });
    }
    return hdv;
  });
}

export function reduceHdvItemSet(
  state: SessionState,
  packet: PacketOf<"demonis.itemSet">,
  now: number,
): SessionState {
  return withDemonis(state, (hdv) => {
    const slot = slotOf(hdv, "itemSet");
    if (slot.reqId === null || slot.reqId !== packet.reqId) return hdv;
    if (packet.status === "busy") {
      return setSlot(hdv, "itemSet", busySlot(slot, "itemSet", now));
    }
    const itemSets = new Map(hdv.itemSets);
    if (packet.status === "none" || packet.status === "missing") {
      itemSets.set(packet.templateId, packet.status);
      return {
        ...setSlot(hdv, "itemSet", {
          ...slot,
          status: packet.status,
          dueAt: null,
        }),
        itemSets,
      };
    }
    if (
      packet.status === "ok" &&
      packet.requestedSet !== undefined &&
      packet.effectiveSet !== undefined &&
      packet.active !== undefined &&
      packet.mixed !== undefined &&
      packet.tiers !== undefined &&
      packet.conditional !== undefined
    ) {
      const data = {
        templateId: packet.templateId,
        requestedSet: packet.requestedSet,
        effectiveSet: packet.effectiveSet,
        active: packet.active,
        mixed: packet.mixed,
        tiers: packet.tiers,
        conditional: packet.conditional,
      };
      itemSets.set(packet.templateId, data);
      return {
        ...setSlot(hdv, "itemSet", {
          ...slot,
          status: "ok",
          dueAt: null,
          data,
        }),
        itemSets,
      };
    }
    return hdv;
  });
}

// --- Eventos locales -------------------------------------------------------------------------

/**
 * `hdv.retryDue`: vence `dueAt` de la clase (reintento tras `busy` o petición diferida). Reserva
 * un `reqId` nuevo (la respuesta `busy` anterior ya no cuenta) y deja `resend` para que el
 * planificador envíe la línea.
 */
export function reduceHdvRetryDue(
  state: SessionState,
  cls: HdvReadClass,
  dueAt: number,
  now: number,
): SessionState {
  return withDemonis(state, (hdv) => {
    const slot = slotOf(hdv, cls);
    if (slot.dueAt !== dueAt || slot.query === null) return hdv;
    const reqId = hdv.nextReqId;
    const isRetry = slot.status === "busy";
    return {
      ...setSlot(hdv, cls, {
        ...slot,
        reqId,
        status: "loading",
        sentAt: now,
        retried: isRetry ? true : slot.retried,
        dueAt: null,
        resend: true,
      }),
      nextReqId: reqId + 1,
      lastSentAt: { ...hdv.lastSentAt, [HDV_BUCKET_OF[cls]]: now },
    };
  });
}

/** `hdv.sent`: el planificador ya envió la petición de `reqId`. */
export function reduceHdvSent(
  state: SessionState,
  cls: HdvReadClass,
  reqId: number,
): SessionState {
  return withDemonis(state, (hdv) => {
    const slot = slotOf(hdv, cls);
    if (!slot.resend || slot.reqId !== reqId) return hdv;
    return setSlot(hdv, cls, { ...slot, resend: false });
  });
}

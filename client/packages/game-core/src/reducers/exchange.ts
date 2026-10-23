/**
 * Reducer del intercambio entre jugadores (sprint 20 T4, subconjunto del sprint 22 T3): `ERK`,
 * `ERE`, `ECK`, `EMK`, `EmK`, `EK`, `EV`. Reglas en `docs/heroes.md` §13.5 y en el sprint 20, T4:
 * cualquier movimiento pone `ready` a falso en los dos lados; `EVa` deja `result: "done"`, `EV`
 * deja `"cancelled"` y el paquete siguiente (cualquiera) deja `exchange = null`
 * (`clearFinishedExchange`, lo llama `reduce` antes de cada paquete).
 */

import type { PacketOf } from "@dc/protocol";

import type {
  ExchangeDistantItem,
  ExchangeLocalItem,
  ExchangeSide,
  ExchangeState,
  SessionState,
} from "../state/types";

function emptySide<T>(): ExchangeSide<T> {
  return { items: new Map(), kamas: 0 };
}

function emptyExchange(type: number): ExchangeState {
  return {
    type,
    phase: "requested",
    local: emptySide<ExchangeLocalItem>(),
    distant: emptySide<ExchangeDistantItem>(),
    ready: { local: false, distant: false },
    lastError: null,
  };
}

/** El paquete siguiente a un resultado (`EV`, `EVa`, `ERE` suelto) borra el intercambio. */
export function clearFinishedExchange(state: SessionState): SessionState {
  if (state.exchange === null || state.exchange.result === undefined) {
    return state;
  }
  return { ...state, exchange: null };
}

export function reduceExchangeRequest(
  state: SessionState,
  packet: PacketOf<"exchange.request">,
): SessionState {
  const me = state.character?.id;
  const peerId = packet.fromId === me ? packet.toId : packet.fromId;
  return {
    ...state,
    exchange: {
      ...emptyExchange(packet.type),
      phase: "requested",
      peerId,
      requestedBy: packet.fromId,
    },
  };
}

export function reduceExchangeRequestError(
  state: SessionState,
  packet: PacketOf<"exchange.requestError">,
): SessionState {
  if (state.exchange === null) {
    return {
      ...state,
      exchange: {
        ...emptyExchange(0),
        phase: "closing",
        result: "cancelled",
        lastError: packet.code,
      },
    };
  }
  return { ...state, exchange: { ...state.exchange, lastError: packet.code } };
}

export function reduceExchangeCreate(
  state: SessionState,
  packet: PacketOf<"exchange.create">,
): SessionState {
  const base = state.exchange ?? emptyExchange(packet.type);
  // El banco o la tienda sustituyen al diálogo que los abrió (sprint 22 T2).
  return {
    ...state,
    dialog: null,
    exchange: { ...base, type: packet.type, phase: "open" },
  };
}

function notReady(exchange: ExchangeState): ExchangeState["ready"] {
  return exchange.ready.local || exchange.ready.distant
    ? { local: false, distant: false }
    : exchange.ready;
}

export function reduceExchangeLocalMove(
  state: SessionState,
  packet: PacketOf<"exchange.localMove">,
): SessionState {
  const exchange = state.exchange;
  if (exchange === null) return state;
  const side = exchange.local;
  let next: ExchangeSide<ExchangeLocalItem>;
  if (packet.what === "kamas") {
    next = { ...side, kamas: packet.kamas };
  } else {
    const items = new Map(side.items);
    if (packet.op === "add") {
      items.set(packet.guid, { qty: packet.quantity, rarity: packet.rarity });
    } else if (packet.op === "qty") {
      const old = items.get(packet.guid);
      if (old !== undefined) {
        items.set(packet.guid, { ...old, qty: packet.quantity });
      }
    } else {
      items.delete(packet.guid);
    }
    next = { ...side, items };
  }
  return {
    ...state,
    exchange: { ...exchange, local: next, ready: notReady(exchange) },
  };
}

export function reduceExchangeDistantMove(
  state: SessionState,
  packet: PacketOf<"exchange.distantMove">,
): SessionState {
  const exchange = state.exchange;
  if (exchange === null) return state;
  const side = exchange.distant;
  let next: ExchangeSide<ExchangeDistantItem>;
  if (packet.what === "kamas") {
    next = { ...side, kamas: packet.kamas };
  } else {
    const items = new Map(side.items);
    if (packet.op === "add") {
      items.set(packet.guid, {
        qty: packet.quantity,
        templateId: packet.templateId,
        effects: packet.effects,
        rarity: packet.rarity,
      });
    } else if (packet.op === "qty") {
      const old = items.get(packet.guid);
      if (old !== undefined) {
        items.set(packet.guid, { ...old, qty: packet.quantity });
      }
    } else {
      items.delete(packet.guid);
    }
    next = { ...side, items };
  }
  return {
    ...state,
    exchange: { ...exchange, distant: next, ready: notReady(exchange) },
  };
}

/** `EK<1|0><id>`: marca el lado de ese id; sin id (otros tipos de intercambio) es el propio. */
export function reduceExchangeReady(
  state: SessionState,
  packet: PacketOf<"exchange.ready">,
): SessionState {
  const exchange = state.exchange;
  if (exchange === null) return state;
  const mine =
    packet.playerId === null || packet.playerId === state.character?.id;
  const ready = mine
    ? { ...exchange.ready, local: packet.ready }
    : { ...exchange.ready, distant: packet.ready };
  return { ...state, exchange: { ...exchange, ready } };
}

export function reduceExchangeLeave(
  state: SessionState,
  packet: PacketOf<"exchange.leave">,
): SessionState {
  const exchange = state.exchange;
  if (exchange === null) return state;
  return {
    ...state,
    exchange: {
      ...exchange,
      phase: "closing",
      result: packet.done ? "done" : "cancelled",
    },
  };
}

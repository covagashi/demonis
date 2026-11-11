/**
 * Reducer del intercambio (sprint 20 T4 y sprint 22 T3): `ERK`, `ERE`, `ECK`, `EL`, `EMK`, `EmK`,
 * `EsK`, `EK`, `EV`, `EBK`, `EBE`, `ESK`, `ESE`. Reglas en `docs/heroes.md` §13.5 y en el sprint 20, T4:
 * cualquier movimiento pone `ready` a falso en los dos lados; `EVa` deja `result: "done"`, `EV`
 * deja `"cancelled"` y el paquete siguiente (cualquiera) deja `exchange = null`
 * (`clearFinishedExchange`, lo llama `reduce` antes de cada paquete).
 */

import type { ItemInstance, PacketOf } from "@dc/protocol";

import { createHdvState } from "../state/hdv";
import type {
  ExchangeDistantItem,
  ExchangeLocalItem,
  ExchangeSide,
  ExchangeState,
  ExchangeStorage,
  SessionState,
  ShopResultKind,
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
  // `ER19`, `ER17` y `ER20` mandan `ECK` y luego un `EREO` espurio con el intercambio ya
  // abierto (GameClient.java:5691-5701, sin `return`; `docs/server-issues.md`): se ignora.
  if (state.exchange.phase === "open") return state;
  return { ...state, exchange: { ...state.exchange, lastError: packet.code } };
}

export function reduceExchangeCreate(
  state: SessionState,
  packet: PacketOf<"exchange.create">,
): SessionState {
  const base = state.exchange ?? emptyExchange(packet.type);
  // El banco o la tienda sustituyen al diálogo que los abrió (sprint 22 T2).
  const { hdv: _previous, ...rest } = base;
  const exchange: ExchangeState = { ...rest, type: packet.type, phase: "open" };
  // `ECK10`/`ECK11`: mercadillo (sprint 25 T5), con estado nuevo en cada apertura.
  if (packet.hdv !== undefined) exchange.hdv = createHdvState(packet.hdv);
  // `ECK0|<actor>` (tienda) y `ECK2|<actor>` (venta a PNJ): el dato es el id del actor.
  // `ECK4|<mercante>` (sprint 47, H21): el dato es el id del personaje mercante.
  if (packet.type === 4 && packet.data !== null) {
    const sellerId = Number(packet.data);
    if (Number.isSafeInteger(sellerId)) exchange.peerId = sellerId;
  }
  if ((packet.type === 0 || packet.type === 2) && packet.data !== null) {
    const npcId = Number(packet.data);
    if (Number.isSafeInteger(npcId)) exchange.npcId = npcId;
  }
  return { ...state, dialog: null, exchange };
}

export function reduceExchangeList(
  state: SessionState,
  packet: PacketOf<"exchange.list">,
): SessionState {
  const exchange = state.exchange;
  if (exchange === null) return state;
  if (packet.shop !== null) {
    return { ...state, exchange: { ...exchange, shop: packet.shop } };
  }
  if (packet.storage !== null) {
    const items = new Map<number, ItemInstance>();
    for (const item of packet.storage.items) items.set(item.guid, item);
    return {
      ...state,
      exchange: {
        ...exchange,
        storage: { items, kamas: packet.storage.kamas },
      },
    };
  }
  // Tiendas de mercante (4) y propia (6), sprint 47 H21: el servidor reenvía la lista entera.
  if (packet.merchant != null) {
    return { ...state, exchange: { ...exchange, merchant: packet.merchant } };
  }
  // Otros tipos: sin interpretar (`docs/backlog.md`, sprint 22 T3).
  return { ...state, exchange: { ...exchange, rawList: packet.raw ?? "" } };
}

export function reduceExchangeStorageMove(
  state: SessionState,
  packet: PacketOf<"exchange.storageMove">,
): SessionState {
  const exchange = state.exchange;
  if (exchange === null) return state;
  const storage = exchange.storage ?? { items: new Map(), kamas: 0 };
  let next: ExchangeStorage;
  if (packet.what === "kamas") {
    next = { ...storage, kamas: packet.kamas };
  } else {
    const items = new Map(storage.items);
    if (packet.op === "add") items.set(packet.item.guid, packet.item);
    else items.delete(packet.guid);
    next = { ...storage, items };
  }
  return { ...state, exchange: { ...exchange, storage: next } };
}

export function reduceExchangeShopResult(
  state: SessionState,
  packet: PacketOf<
    | "exchange.buyOk"
    | "exchange.buyError"
    | "exchange.sellOk"
    | "exchange.sellError"
  >,
): SessionState {
  const exchange = state.exchange;
  if (exchange === null) return state;
  const kind = packet.kind.slice("exchange.".length) as ShopResultKind;
  const count = (exchange.shopResult?.count ?? 0) + 1;
  return { ...state, exchange: { ...exchange, shopResult: { kind, count } } };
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
      // Sin rareza en el paquete: se conserva la anterior (trampas del sprint 22).
      const rarity = packet.rarity ?? items.get(packet.guid)?.rarity ?? null;
      items.set(packet.guid, { qty: packet.quantity, rarity });
    } else if (packet.op === "qty") {
      // Con un objeto que aún no estaba (el primero del trueque con PNJ, de dos campos) se añade.
      const old = items.get(packet.guid);
      items.set(
        packet.guid,
        old === undefined
          ? { qty: packet.quantity, rarity: null }
          : { ...old, qty: packet.quantity },
      );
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
        // Retirada parcial (`EmKO+` de 4 campos): sin rareza, se conserva la anterior.
        rarity: packet.rarity ?? items.get(packet.guid)?.rarity ?? null,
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

/**
 * `EK<1|0><id>`: marca el lado de ese id. Sin id es el lado del PNJ (`PlayerExchange.java:449-457,541-542`,
 * `GAME_SEND_EXCHANGE_OK(client, ok)` del trueque y de las mascotas): el Flash marca como lejano
 * todo id distinto del propio, también el vacío (`aks/Exchange.as:273-279`).
 */
export function reduceExchangeReady(
  state: SessionState,
  packet: PacketOf<"exchange.ready">,
): SessionState {
  const exchange = state.exchange;
  if (exchange === null) return state;
  const mine =
    packet.playerId !== null && packet.playerId === state.character?.id;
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

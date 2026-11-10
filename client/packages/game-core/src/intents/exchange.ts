/**
 * Intenciones del intercambio entre jugadores (sprint 20 T4, nombres del sprint 22):
 * `requestTrade` -> `ER1|<id>`, `acceptTrade` -> `EA`, `offerItem` -> `EMO+<guid>|<cantidad>`,
 * `toggleReady` -> `EK`, `leaveExchange` -> `EV` (`game/GameClient.java:3225-3279`, `:5440-5545`).
 * `openNpcShop` -> `ER0|<actor>`, `buy` -> `EB`, `sell` -> `ES`, `withdrawOffer` -> `EMO-`,
 * `offerKamas` -> `EMG`, `storeItem`/`takeItem` -> `EMO+`/`EMO-` y `storeKamas` -> `EMG<n>` con el
 * banco (tipo 5) abierto (`game/GameClient.java:4156-4177,5413-5817`). Reglas locales: no en pelea; cantidad entre 1 y la disponible; objeto con `position === -1`.
 */

import { out } from "@dc/protocol";

import type { SessionState } from "../state/types";
import { bankCraftCloseLine } from "./bankCraft";
import { refuse } from "./login";
import type {
  AcceptTradeIntent,
  BuyFromMerchantIntent,
  BuyIntent,
  CollectorLootIntent,
  IntentFailure,
  IntentOutcome,
  LeaveExchangeIntent,
  MerchantModeIntent,
  NpcTradeIntent,
  OfferItemIntent,
  OfferKamasIntent,
  OpenMerchantIntent,
  OpenMountInventoryIntent,
  OpenNpcShopIntent,
  OpenOwnStoreIntent,
  RemoveFromStoreIntent,
  RequestTradeIntent,
  SellInStoreIntent,
  SellIntent,
  StoreItemIntent,
  StoreKamasIntent,
  TakeItemIntent,
  ToggleReadyIntent,
  WithdrawOfferIntent,
} from "./types";

/** Tipos de intercambio (`ECK<tipo>`, sprint 22). */
const NPC_SHOP = 0;
const PLAYER_TRADE = 1;
const NPC_SELL = 2;
const STORAGE = 5;
/** Botín del recaudador (`ECK8`, sprint 47 H22): solo retirar. */
const COLLECTOR = 8;
/** Inventario de la montura (`ECK15`, sprint 47 H64): guardar y sacar, sin kamas. */
const MOUNT = 15;

function gate(state: SessionState): IntentFailure | null {
  if (state.phase !== "world" || state.character === null) return "phase";
  if (state.fight !== null) return "fight";
  return null;
}

function send(state: SessionState, line: string): IntentOutcome {
  return {
    result: { ok: true },
    state,
    effects: [{ type: "send", line }],
  };
}

export function requestTradeIntent(
  state: SessionState,
  intent: RequestTradeIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  const { playerId } = intent;
  if (
    !Number.isSafeInteger(playerId) ||
    playerId <= 0 ||
    playerId === state.character?.id
  ) {
    return refuse(state, "invalid");
  }
  if (state.exchange !== null && state.exchange.result === undefined) {
    return refuse(state, "busy");
  }
  return send(state, out.exchange.request(PLAYER_TRADE, playerId));
}

/**
 * `ER2|<actor>`: trueque con un PNJ del mapa. El servidor contesta `ECK2|<actor>` y el
 * intercambio sigue como uno entre jugadores (`game/GameClient.java:5812-5820`).
 */
export function npcTradeIntent(
  state: SessionState,
  intent: NpcTradeIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  const actor = state.actors.get(intent.actorId);
  if (actor?.wire.type !== "npc") return refuse(state, "notFound");
  if (state.exchange !== null && state.exchange.result === undefined) {
    return refuse(state, "busy");
  }
  return send(state, out.exchange.request(NPC_SELL, intent.actorId));
}

/** Tiendas de mercante (sprint 47, H21; `game/GameClient.java:3326-3400,4053-4105,5176-5250`). */
const MERCHANT = 4;
const OWN_STORE = 6;

const free = (state: SessionState): boolean =>
  state.exchange === null || state.exchange.result !== undefined;

export function openMerchantIntent(
  state: SessionState,
  intent: OpenMerchantIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  if (state.actors.get(intent.actorId)?.wire.type !== "merchant") {
    return refuse(state, "notFound");
  }
  if (!free(state)) return refuse(state, "busy");
  return send(state, out.exchange.request(MERCHANT, intent.actorId));
}

export function buyFromMerchantIntent(
  state: SessionState,
  intent: BuyFromMerchantIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  const exchange = openExchange(state, [MERCHANT]);
  if (exchange === null) return refuse(state, "invalid");
  const entry = exchange.merchant?.find((e) => e.guid === intent.guid);
  if (entry === undefined) return refuse(state, "notFound");
  if (!positive(intent.quantity) || intent.quantity > entry.quantity) {
    return refuse(state, "invalid");
  }
  if (entry.price * intent.quantity > state.inventory.kamas) {
    return refuse(state, "invalid");
  }
  return send(
    state,
    out.exchange.buyFromMerchant(intent.guid, intent.quantity),
  );
}

export function openOwnStoreIntent(
  state: SessionState,
  _intent: OpenOwnStoreIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  if (!free(state)) return refuse(state, "busy");
  const me = state.character?.id;
  if (me === undefined) return refuse(state, "phase");
  return send(state, out.exchange.openOwnStore(me));
}

export function sellInStoreIntent(
  state: SessionState,
  intent: SellInStoreIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  if (openExchange(state, [OWN_STORE]) === null)
    return refuse(state, "invalid");
  const item = state.inventory.items.get(intent.guid);
  if (item === undefined) return refuse(state, "notFound");
  if (item.position !== -1) return refuse(state, "invalid");
  if (
    !positive(intent.quantity) ||
    intent.quantity > item.quantity ||
    !positive(intent.price)
  ) {
    return refuse(state, "invalid");
  }
  return send(
    state,
    out.exchange.sellInStore(intent.guid, intent.quantity, intent.price),
  );
}

export function removeFromStoreIntent(
  state: SessionState,
  intent: RemoveFromStoreIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  const exchange = openExchange(state, [OWN_STORE]);
  if (exchange === null) return refuse(state, "invalid");
  const entry = exchange.merchant?.find((e) => e.guid === intent.guid);
  if (entry === undefined) return refuse(state, "notFound");
  if (!positive(intent.quantity) || intent.quantity > entry.quantity) {
    return refuse(state, "invalid");
  }
  return send(state, out.exchange.removeItem(intent.guid, intent.quantity));
}

/** `Eq` sin intercambio abierto; `EQ` solo tras la tasa (`Eq1|1|<tasa>`). */
export function merchantModeIntent(
  state: SessionState,
  intent: MerchantModeIntent,
  _now: number,
): IntentOutcome {
  if (intent.cancel === true) {
    return {
      result: { ok: true },
      state: { ...state, world: { ...state.world, merchantTax: null } },
      effects: [],
    };
  }
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  if (!free(state)) return refuse(state, "busy");
  if (!intent.confirm) return send(state, out.exchange.askMerchantMode());
  if (state.world.merchantTax === null) return refuse(state, "invalid");
  const next = send(state, out.exchange.confirmMerchantMode());
  return {
    ...next,
    state: { ...next.state, world: { ...next.state.world, merchantTax: null } },
  };
}

/** `ER15`: inventario de la montura equipada (`game/GameClient.java:5668-5679`). */
export function openMountInventoryIntent(
  state: SessionState,
  _intent: OpenMountInventoryIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  if (state.world.mount.equipped == null) return refuse(state, "notFound");
  if (state.exchange !== null && state.exchange.result === undefined) {
    return refuse(state, "busy");
  }
  return send(state, out.exchange.openMountInventory());
}

/** `ER8|<recaudador>`: abre su botín; el servidor exige gremio y derecho (`game/GameClient.java:5840-5855`). */
export function collectorLootIntent(
  state: SessionState,
  intent: CollectorLootIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  const actor = state.actors.get(intent.actorId);
  if (actor?.wire.type !== "collector") return refuse(state, "notFound");
  if (state.exchange !== null && state.exchange.result === undefined) {
    return refuse(state, "busy");
  }
  return send(state, out.exchange.request(COLLECTOR, intent.actorId));
}

export function acceptTradeIntent(
  state: SessionState,
  _intent: AcceptTradeIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  const exchange = state.exchange;
  if (
    exchange === null ||
    exchange.phase !== "requested" ||
    exchange.requestedBy === state.character?.id
  ) {
    return refuse(state, "invalid");
  }
  return send(state, out.exchange.accept());
}

export function offerItemIntent(
  state: SessionState,
  intent: OfferItemIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  const exchange = state.exchange;
  if (exchange === null || exchange.phase !== "open") {
    return refuse(state, "invalid");
  }
  const item = state.inventory.items.get(intent.guid);
  if (item === undefined) return refuse(state, "notFound");
  if (item.position !== -1) return refuse(state, "invalid");
  const offered = exchange.local.items.get(intent.guid)?.qty ?? 0;
  const available = item.quantity - offered;
  const { quantity } = intent;
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > available) {
    return refuse(state, "invalid");
  }
  return send(state, out.exchange.addItem(intent.guid, quantity));
}

export function toggleReadyIntent(
  state: SessionState,
  _intent: ToggleReadyIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  if (state.exchange === null || state.exchange.phase !== "open") {
    return refuse(state, "invalid");
  }
  return send(state, out.exchange.ready());
}

export function leaveExchangeIntent(
  state: SessionState,
  _intent: LeaveExchangeIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  const exchange = state.exchange;
  if (exchange === null) return refuse(state, "invalid");
  const outcome = send(state, out.exchange.leave());
  // Fabricación con el banco abierta (sprint 48, H58): `YCF|X` antes del `EV`, como el Flash.
  const closeBank = bankCraftCloseLine(state);
  if (closeBank !== null) {
    outcome.effects.unshift({ type: "send", line: closeBank });
  }
  // Petición aún sin aceptar: el servidor manda `EV` solo al otro y a quien la deja no le contesta
  // nada (game/GameClient.java:5963-5970), así que se limpia aquí.
  if (exchange.phase === "requested" && exchange.result === undefined) {
    return { ...outcome, state: { ...state, exchange: null } };
  }
  return outcome;
}

function openExchange(state: SessionState, types: readonly number[]) {
  const exchange = state.exchange;
  if (
    exchange === null ||
    exchange.phase !== "open" ||
    exchange.result !== undefined ||
    !types.includes(exchange.type)
  ) {
    return null;
  }
  return exchange;
}

function positive(n: number): boolean {
  return Number.isSafeInteger(n) && n >= 1;
}

export function openNpcShopIntent(
  state: SessionState,
  intent: OpenNpcShopIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  if (!Number.isSafeInteger(intent.actorId)) return refuse(state, "invalid");
  if (
    state.dialog !== null ||
    (state.exchange !== null && state.exchange.result === undefined)
  ) {
    return refuse(state, "busy");
  }
  if (state.actors.get(intent.actorId)?.kind !== "npc") {
    return refuse(state, "notFound");
  }
  return send(state, out.exchange.request(NPC_SHOP, intent.actorId));
}

export function buyIntent(
  state: SessionState,
  intent: BuyIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  const exchange = openExchange(state, [NPC_SHOP]);
  if (exchange === null) return refuse(state, "invalid");
  if (!positive(intent.quantity)) return refuse(state, "invalid");
  // Solo se compra lo que el catálogo ofrece. El precio no se conoce aquí (sale de la plantilla
  // del lang): si no alcanzan las kamas el servidor responde `EBE` (GameClient.java:3539-3540);
  // más de 100000 unidades no tienen respuesta (:3466).
  if (!exchange.shop?.some((e) => e.templateId === intent.templateId)) {
    return refuse(state, "notFound");
  }
  return send(state, out.exchange.buy(intent.templateId, intent.quantity));
}

export function sellIntent(
  state: SessionState,
  intent: SellIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  if (openExchange(state, [NPC_SHOP]) === null) return refuse(state, "invalid");
  const item = state.inventory.items.get(intent.guid);
  if (item === undefined) return refuse(state, "notFound");
  if (item.position !== -1) return refuse(state, "invalid");
  if (!positive(intent.quantity) || intent.quantity > item.quantity) {
    return refuse(state, "invalid");
  }
  return send(state, out.exchange.sell(intent.guid, intent.quantity));
}

export function withdrawOfferIntent(
  state: SessionState,
  intent: WithdrawOfferIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  // Taller con cliente (12 y 13, sprint 48 H23): los ingredientes se quitan igual.
  const exchange = openExchange(state, [PLAYER_TRADE, NPC_SELL, 12, 13]);
  if (exchange === null) return refuse(state, "invalid");
  const offered = exchange.local.items.get(intent.guid);
  if (offered === undefined) return refuse(state, "notFound");
  if (!positive(intent.quantity) || intent.quantity > offered.qty) {
    return refuse(state, "invalid");
  }
  return send(state, out.exchange.removeItem(intent.guid, intent.quantity));
}

export function offerKamasIntent(
  state: SessionState,
  intent: OfferKamasIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  if (openExchange(state, [PLAYER_TRADE, NPC_SELL]) === null) {
    return refuse(state, "invalid");
  }
  const { amount } = intent;
  if (
    !Number.isSafeInteger(amount) ||
    amount < 0 ||
    amount > state.inventory.kamas
  ) {
    return refuse(state, "invalid");
  }
  return send(state, out.exchange.kamas(amount));
}

export function storeItemIntent(
  state: SessionState,
  intent: StoreItemIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  if (openExchange(state, [STORAGE, MOUNT]) === null) {
    return refuse(state, "invalid");
  }
  const item = state.inventory.items.get(intent.guid);
  if (item === undefined) return refuse(state, "notFound");
  if (item.position !== -1) return refuse(state, "invalid");
  if (!positive(intent.quantity) || intent.quantity > item.quantity) {
    return refuse(state, "invalid");
  }
  return send(state, out.exchange.addItem(intent.guid, intent.quantity));
}

export function takeItemIntent(
  state: SessionState,
  intent: TakeItemIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  const exchange = openExchange(state, [STORAGE, COLLECTOR, MOUNT]);
  if (exchange === null) return refuse(state, "invalid");
  const item = exchange.storage?.items.get(intent.guid);
  if (item === undefined) return refuse(state, "notFound");
  if (!positive(intent.quantity) || intent.quantity > item.quantity) {
    return refuse(state, "invalid");
  }
  return send(state, out.exchange.removeItem(intent.guid, intent.quantity));
}

export function storeKamasIntent(
  state: SessionState,
  intent: StoreKamasIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return refuse(state, blocked);
  const exchange = openExchange(state, [STORAGE, COLLECTOR]);
  if (exchange === null) return refuse(state, "invalid");
  const { amount } = intent;
  // Al recaudador no se le dan kamas (`game/GameClient.java:4170-4200`).
  if (exchange.type === COLLECTOR && amount > 0)
    return refuse(state, "invalid");
  if (!Number.isSafeInteger(amount) || amount === 0) {
    return refuse(state, "invalid");
  }
  const available =
    amount > 0 ? state.inventory.kamas : (exchange.storage?.kamas ?? 0);
  if (Math.abs(amount) > available) return refuse(state, "invalid");
  return send(state, out.exchange.kamas(amount));
}

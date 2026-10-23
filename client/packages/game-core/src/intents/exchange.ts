/**
 * Intenciones del intercambio entre jugadores (sprint 20 T4, nombres del sprint 22):
 * `requestTrade` -> `ER1|<id>`, `acceptTrade` -> `EA`, `offerItem` -> `EMO+<guid>|<cantidad>`,
 * `toggleReady` -> `EK`, `leaveExchange` -> `EV` (`game/GameClient.java:3208-3262`, `:5440-5545`).
 * Reglas locales: no en pelea; cantidad entre 1 y la disponible; objeto con `position === -1`.
 */

import { out } from "@dc/protocol";

import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  AcceptTradeIntent,
  IntentFailure,
  IntentOutcome,
  LeaveExchangeIntent,
  OfferItemIntent,
  RequestTradeIntent,
  ToggleReadyIntent,
} from "./types";

/** Tipo de intercambio con otro jugador. */
const PLAYER_TRADE = 1;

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
  if (state.exchange === null) return refuse(state, "invalid");
  return send(state, out.exchange.leave());
}

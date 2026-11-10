/**
 * Intenciones del taller con cliente (sprint 48, H23). Fuentes relativas a `02-game/src/`:
 * `ER12|<cliente>|<skill>` y `ER13|<artesano>|<skill>` (`game/GameClient.java:5474-5640`), `EP`
 * (`:5153-5172`, solo el cliente: `CraftSecure.getNeeder()`). Los ingredientes, el «listo» y la
 * salida son los del intercambio (`offerItem`, `withdrawOffer`, `toggleReady`, `leaveExchange`).
 */

import { out } from "@dc/protocol";

import { SECURE_CRAFT_CLIENT } from "../state/secureCraft";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  IntentOutcome,
  PayItemIntent,
  PayKamasIntent,
  RequestCraftIntent,
} from "./types";

function send(state: SessionState, line: string): IntentOutcome {
  return { result: { ok: true }, state, effects: [{ type: "send", line }] };
}

const positive = (n: number): boolean => Number.isSafeInteger(n) && n >= 1;

export function requestCraftIntent(
  state: SessionState,
  intent: RequestCraftIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (state.fight !== null) return refuse(state, "fight");
  if (state.exchange !== null && state.exchange.result === undefined) {
    return refuse(state, "busy");
  }
  const { playerId, skillId } = intent;
  if (
    !positive(playerId) ||
    playerId === state.character.id ||
    !positive(skillId) ||
    (intent.mode !== "invite" && intent.mode !== "ask")
  ) {
    return refuse(state, "invalid");
  }
  if (state.actors.get(playerId)?.wire.type !== "player") {
    return refuse(state, "notFound");
  }
  return send(
    state,
    out.exchange.requestCraft(
      intent.mode === "invite" ? 12 : 13,
      playerId,
      skillId,
    ),
  );
}

/** Taller con cliente abierto en el lado del cliente, o `null`. */
function clientSide(state: SessionState) {
  const exchange = state.exchange;
  if (
    exchange === null ||
    exchange.phase !== "open" ||
    exchange.result !== undefined ||
    exchange.type !== SECURE_CRAFT_CLIENT ||
    exchange.secureCraft === undefined
  ) {
    return null;
  }
  return exchange.secureCraft;
}

export function payItemIntent(
  state: SessionState,
  intent: PayItemIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  const secure = clientSide(state);
  if (secure === null) return refuse(state, "invalid");
  if ((intent.bar !== 1 && intent.bar !== 2) || !positive(intent.quantity)) {
    return refuse(state, "invalid");
  }
  const bar = intent.bar === 1 ? secure.pay : secure.payIfSuccess;
  const inBar = bar.items.get(intent.guid)?.qty ?? 0;
  if (intent.add) {
    const item = state.inventory.items.get(intent.guid);
    if (item === undefined) return refuse(state, "notFound");
    if (item.position !== -1) return refuse(state, "invalid");
    if (intent.quantity > item.quantity - inBar)
      return refuse(state, "invalid");
  } else if (inBar === 0 || intent.quantity > inBar) {
    return refuse(state, "invalid");
  }
  return send(
    state,
    out.exchange.payItem(intent.bar, intent.add, intent.guid, intent.quantity),
  );
}

export function payKamasIntent(
  state: SessionState,
  intent: PayKamasIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (clientSide(state) === null) return refuse(state, "invalid");
  const { kamas } = intent;
  if (
    (intent.bar !== 1 && intent.bar !== 2) ||
    !Number.isSafeInteger(kamas) ||
    kamas < 0 ||
    kamas > state.inventory.kamas
  ) {
    return refuse(state, "invalid");
  }
  return send(state, out.exchange.payKamas(intent.bar, kamas));
}

/**
 * Intenciones de casas, cofres y teclado de código (sprint 24 T5). Envían `KK`, `KV`, `hB`, `hS`,
 * `hV` y `hQ` (`game/GameClient.java:8351-8376, 8485-8531`, en `02-game/src`). `submitCode` solo
 * vale con el teclado abierto por un `KCK` (que sale de las skills de casa y de cofre): `KK0|<n>`
 * también reparte puntos de característica cuando el servidor abre el teclado para eso, y el
 * cliente nunca debe disparar ese camino por su cuenta.
 */

import { out } from "@dc/protocol";

import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  BuyHouseIntent,
  CloseCodeIntent,
  CloseHouseDialogIntent,
  HouseGuildIntent,
  IntentOutcome,
  LeaveHouseIntent,
  SellHouseIntent,
  SubmitCodeIntent,
} from "./types";

/** Precio máximo de venta: `Integer` del servidor, 2 000 000 000 (sprint 24 T5). */
export const HOUSE_PRICE_MAX = 2_000_000_000;

function inWorld(state: SessionState): boolean {
  return state.phase === "world" && state.character !== null;
}

function send(state: SessionState, line: string): IntentOutcome {
  return { result: { ok: true }, state, effects: [{ type: "send", line }] };
}

/** `KK0|<código>` en `enter` y `KK1|<código>` en `set`; solo dígitos y como mucho `digits`. */
export function submitCodeIntent(
  state: SessionState,
  intent: SubmitCodeIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  const pad = state.world.codePad;
  if (pad === null) return refuse(state, "unavailable");
  const { code } = intent;
  if (
    typeof code !== "string" ||
    !/^[0-9]+$/.test(code) ||
    code.length > pad.digits
  ) {
    return refuse(state, "invalid");
  }
  const next =
    pad.wrong === false
      ? state
      : {
          ...state,
          world: { ...state.world, codePad: { ...pad, wrong: false } },
        };
  return send(next, out.house.code(pad.mode, code));
}

/** `KV`: cierra el teclado. */
export function closeCodeIntent(
  state: SessionState,
  _intent: CloseCodeIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (state.world.codePad === null) return refuse(state, "unavailable");
  return send(
    { ...state, world: { ...state.world, codePad: null } },
    out.house.closeCode(),
  );
}

/** `hB<precio>` con el precio del diálogo abierto (el servidor ignora el argumento). */
export function buyHouseIntent(
  state: SessionState,
  _intent: BuyHouseIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  const dialog = state.world.houseDialog;
  if (dialog === null) return refuse(state, "unavailable");
  return send(state, out.house.buy(dialog.price));
}

/** `hS<precio>` con el diálogo abierto; precio entero de 1 a 2 000 000 000. */
export function sellHouseIntent(
  state: SessionState,
  intent: SellHouseIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (state.world.houseDialog === null) return refuse(state, "unavailable");
  const { price } = intent;
  if (!Number.isSafeInteger(price) || price < 1 || price > HOUSE_PRICE_MAX) {
    return refuse(state, "invalid");
  }
  return send(state, out.house.sell(price));
}

/** `hV`: cierra el diálogo de compra o venta. */
export function closeHouseDialogIntent(
  state: SessionState,
  _intent: CloseHouseDialogIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (state.world.houseDialog === null) return refuse(state, "unavailable");
  return send(
    {
      ...state,
      world: { ...state.world, houseDialog: null },
    },
    out.house.closeDialog(),
  );
}

/** `hQ<id>`: salir de la casa o expulsar a un jugador de ella. */
export function leaveHouseIntent(
  state: SessionState,
  intent: LeaveHouseIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (state.fight !== null) return refuse(state, "fight");
  if (!Number.isSafeInteger(intent.id) || intent.id < 0) {
    return refuse(state, "invalid");
  }
  return send(state, out.house.leave(intent.id));
}

/** Suma de los derechos de casa para el gremio (`kernel/Constant.java`, `H_GBLASON` a `H_GREPOS`). */
export const HOUSE_GUILD_RIGHTS_ALL = 2 | 4 | 8 | 16 | 32 | 64 | 128 | 256;

/**
 * `hG`, `hG+`, `hG-` y `hG<derechos>` (`game/world/HouseManager.java:245-279`): solo con gremio. El
 * servidor actúa sobre la casa en la que entró el personaje (`getInHouse`); compartir, dejar de
 * compartir y los derechos piden antes el estado (`hG`), como `GuildHouseRights.as`.
 */
export function houseGuildIntent(
  state: SessionState,
  intent: HouseGuildIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (state.fight !== null) return refuse(state, "fight");
  if (state.social.guild === null) return refuse(state, "noGuild");
  if (intent.op === "state") return send(state, out.house.guild("state"));
  const known = state.world.houseGuild;
  if (known === null) return refuse(state, "unavailable");
  switch (intent.op) {
    case "share":
      return send(state, out.house.guild("share"));
    case "unshare":
      if (known.guild === null) return refuse(state, "invalid");
      return send(state, out.house.guild("unshare"));
    case "rights": {
      const r = intent.rights;
      if (
        r === undefined ||
        !Number.isSafeInteger(r) ||
        r < 0 ||
        (r & ~HOUSE_GUILD_RIGHTS_ALL) !== 0
      ) {
        return refuse(state, "invalid");
      }
      if (known.guild === null) return refuse(state, "unavailable");
      return send(state, out.house.guildRights(r));
    }
    default:
      return refuse(state, "invalid");
  }
}

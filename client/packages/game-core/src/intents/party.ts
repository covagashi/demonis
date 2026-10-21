/**
 * Intención `partyInvite` (sprint 16 T3): `PI<nombre>`. El servidor busca al jugador por nombre y
 * contesta con `PIE`/`PIK` (`game/GameClient.java:9520-9522,9645-9675`, en `02-game/src`).
 */

import { out } from "@dc/protocol";

import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type { IntentOutcome, PartyInviteIntent } from "./types";

/** Longitud máxima de un nombre de personaje del servidor. */
const NAME_MAX = 40;

export function partyInviteIntent(
  state: SessionState,
  intent: PartyInviteIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  const { name } = intent;
  if (
    typeof name !== "string" ||
    name.length < 1 ||
    name.length > NAME_MAX ||
    /[|\n\r\0]/.test(name) ||
    name === state.character.name
  ) {
    return refuse(state, "invalid");
  }
  return {
    result: { ok: true },
    state,
    effects: [{ type: "send", line: out.hud.partyInvite(name) }],
  };
}

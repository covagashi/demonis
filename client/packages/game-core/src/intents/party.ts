/**
 * Intención `partyInvite` (sprint 16 T3): `PI<nombre>`. El servidor busca al jugador por nombre y
 * contesta con `PIE`/`PIK` (`game/GameClient.java:9520-9522,9645-9675`, en `02-game/src`).
 */

import { out } from "@dc/protocol";

import { reducePartyRefused } from "../reducers/party";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  AcceptPartyIntent,
  AllFollowIntent,
  FollowMemberIntent,
  IntentOutcome,
  KickFromPartyIntent,
  LeavePartyIntent,
  LocatePartyIntent,
  PartyInviteIntent,
  RefusePartyIntent,
} from "./types";

/** Tamaño máximo del grupo (`game/GameClient.java:9667-9670`: con 8 contesta `PIEf`). */
const PARTY_MAX = 8;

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
  // Con 8 miembros el servidor contestaría `PIEf`; se rechaza sin enviar.
  if (state.party !== null && state.party.members.size >= PARTY_MAX) {
    return refuse(state, "limit");
  }
  return sendLine(state, out.hud.partyInvite(name));
}

function sendLine(state: SessionState, line: string): IntentOutcome {
  return {
    result: { ok: true },
    state,
    effects: [{ type: "send", line }],
  };
}

const inWorld = (state: SessionState): boolean =>
  state.phase === "world" && state.character !== null;

const isLeader = (state: SessionState): boolean =>
  state.party !== null &&
  state.character !== null &&
  state.party.leaderId === state.character.id;

const validId = (id: unknown): id is number =>
  typeof id === "number" && Number.isSafeInteger(id) && id > 0;

/** `PA` (`game/GameClient.java:9535-9564`): solo si hay una invitación en la que soy el invitado. */
export function acceptPartyIntent(
  state: SessionState,
  _intent: AcceptPartyIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (state.party?.invite?.to !== state.character?.name) {
    return refuse(state, "notFound");
  }
  return sendLine(state, out.hud.partyAccept());
}

/**
 * `PR` (`game/GameClient.java:9677-9689`): rechaza la invitación pendiente. El servidor solo avisa
 * al invitador, así que la invitación se borra aquí, como haría `PR` al llegar.
 */
export function refusePartyIntent(
  state: SessionState,
  _intent: RefusePartyIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (state.party?.invite == null) return refuse(state, "notFound");
  return sendLine(reducePartyRefused(state), out.hud.partyRefuse());
}

/** `PV` (`game/GameClient.java:9691-9701`). */
export function leavePartyIntent(
  state: SessionState,
  _intent: LeavePartyIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (state.party === null || state.party.leaderId === null) {
    return refuse(state, "notFound");
  }
  return sendLine(state, out.hud.partyLeave());
}

/** `PV<id>` (`game/GameClient.java:9702-9719`): solo el jefe, y a otro miembro. */
export function kickFromPartyIntent(
  state: SessionState,
  intent: KickFromPartyIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (!validId(intent.id)) return refuse(state, "invalid");
  if (state.party === null) return refuse(state, "notFound");
  if (!isLeader(state)) return refuse(state, "unavailable");
  if (
    intent.id === state.character?.id ||
    !state.party.members.has(intent.id)
  ) {
    return refuse(state, "invalid");
  }
  return sendLine(state, out.hud.partyKick(intent.id));
}

/** `PF+<id>` / `PF-<id>` (`game/GameClient.java:9566-9599`). */
export function followMemberIntent(
  state: SessionState,
  intent: FollowMemberIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (!validId(intent.id) || typeof intent.on !== "boolean") {
    return refuse(state, "invalid");
  }
  if (state.party === null) return refuse(state, "notFound");
  if (
    intent.id === state.character?.id ||
    !state.party.members.has(intent.id)
  ) {
    return refuse(state, "invalid");
  }
  return sendLine(state, out.hud.partyFollow(intent.id, intent.on));
}

/** `PG+<id>` / `PG-<id>` (`game/GameClient.java:9601-9643`): solo el jefe. */
export function allFollowIntent(
  state: SessionState,
  intent: AllFollowIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (!validId(intent.id) || typeof intent.on !== "boolean") {
    return refuse(state, "invalid");
  }
  if (state.party === null) return refuse(state, "notFound");
  if (!isLeader(state)) return refuse(state, "unavailable");
  if (!state.party.members.has(intent.id)) return refuse(state, "invalid");
  return sendLine(state, out.hud.partyFollowAll(intent.id, intent.on));
}

/** `PW` (`game/GameClient.java:9722-9738`): el servidor contesta `IH`. */
export function locatePartyIntent(
  state: SessionState,
  _intent: LocatePartyIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (state.party === null || state.party.leaderId === null) {
    return refuse(state, "notFound");
  }
  return sendLine(state, out.hud.partyLocate());
}

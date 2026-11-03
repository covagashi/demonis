/**
 * Intenciones de amigos y enemigos (sprint 23 T3). Envían `FA`, `FD`, `FL`, `FO`, `iA`, `iD` e
 * `iL` (`game/GameClient.java:6175-6287,8382-8490`, en `02-game/src`). El servidor resuelve los
 * nombres; aquí solo se validan por forma, como `partyInvite`.
 */

import { type FriendRef, out } from "@dc/protocol";

import { findKey, markRemoval, setNotify } from "../reducers/social";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  AddEnemyByAccountIntent,
  AddEnemyIntent,
  AddFriendByAccountIntent,
  AddFriendIntent,
  IntentOutcome,
  RefreshEnemiesIntent,
  RefreshFriendsIntent,
  RemoveEnemyIntent,
  RemoveFriendIntent,
  SetFriendNotifyIntent,
} from "./types";

/** Longitud máxima de un nombre de personaje o seudónimo. */
const NAME_MAX = 40;

function validText(text: unknown): text is string {
  return (
    typeof text === "string" &&
    text.length >= 1 &&
    text.length <= NAME_MAX &&
    !/[|\n\r\0;]/.test(text)
  );
}

function send(state: SessionState, line: string): IntentOutcome {
  return {
    result: { ok: true },
    state,
    effects: [{ type: "send", line }],
  };
}

function inWorld(state: SessionState): boolean {
  return state.phase === "world" && state.character !== null;
}

export function addFriendIntent(
  state: SessionState,
  intent: AddFriendIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (!validText(intent.name) || intent.name === state.character?.name) {
    return refuse(state, "invalid");
  }
  return send(state, out.friends.add({ kind: "name", value: intent.name }));
}

export function addFriendByAccountIntent(
  state: SessionState,
  intent: AddFriendByAccountIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (!validText(intent.account)) return refuse(state, "invalid");
  return send(
    state,
    out.friends.add({ kind: "account", value: intent.account }),
  );
}

function refFor(
  intent: { account?: string; name?: string },
  known: string | null,
): FriendRef | null {
  if (intent.account !== undefined) {
    return validText(intent.account)
      ? { kind: "account", value: intent.account }
      : null;
  }
  if (known !== null) return { kind: "account", value: known };
  return validText(intent.name) ? { kind: "name", value: intent.name } : null;
}

export function removeFriendIntent(
  state: SessionState,
  intent: RemoveFriendIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (intent.account === undefined && intent.name === undefined) {
    return refuse(state, "invalid");
  }
  const key = findKey(state.social.friends, intent);
  const ref = refFor(intent, key);
  if (ref === null) return refuse(state, "invalid");
  return send(markRemoval(state, "friend", key), out.friends.remove(ref));
}

export function addEnemyIntent(
  state: SessionState,
  intent: AddEnemyIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (!validText(intent.name) || intent.name === state.character?.name) {
    return refuse(state, "invalid");
  }
  return send(
    state,
    out.friends.enemyAdd({ kind: "name", value: intent.name }),
  );
}

export function addEnemyByAccountIntent(
  state: SessionState,
  intent: AddEnemyByAccountIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (!validText(intent.account)) return refuse(state, "invalid");
  return send(
    state,
    out.friends.enemyAdd({ kind: "account", value: intent.account }),
  );
}

export function removeEnemyIntent(
  state: SessionState,
  intent: RemoveEnemyIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (intent.account === undefined && intent.name === undefined) {
    return refuse(state, "invalid");
  }
  const key = findKey(state.social.enemies, intent);
  const ref = refFor(intent, key);
  if (ref === null) return refuse(state, "invalid");
  return send(markRemoval(state, "enemy", key), out.friends.enemyRemove(ref));
}

export function refreshFriendsIntent(
  state: SessionState,
  _intent: RefreshFriendsIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  return send(state, out.friends.list());
}

export function refreshEnemiesIntent(
  state: SessionState,
  _intent: RefreshEnemiesIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  return send(state, out.friends.enemyList());
}

export function setFriendNotifyIntent(
  state: SessionState,
  intent: SetFriendNotifyIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (typeof intent.on !== "boolean") return refuse(state, "invalid");
  // El servidor solo contesta `BN`; se refleja el cambio al enviarlo.
  return send(setNotify(state, intent.on), out.friends.notify(intent.on));
}

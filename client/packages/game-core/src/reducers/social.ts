/**
 * Reducer de amigos y enemigos (sprint 23 T3; el sprint dice `state/social.ts`, pero los
 * reducers de este repo viven en `reducers/`). Fuentes en `packets/friends.ts` de
 * `@dc/protocol`. Puro: no muta.
 */

import type { InfoEntry, PacketOf } from "@dc/protocol";

import { extractConnectName, isConnectInfo } from "../chat/friendConnect";
import type { FriendEntry, SessionState, SocialState } from "../state/types";

function toMap(
  entries: readonly FriendEntry[],
): ReadonlyMap<string, FriendEntry> {
  return new Map(entries.map((e) => [e.account, e]));
}

/** Copia del mapa con `entry` añadida y sin otra clave que tenga su mismo nombre de personaje. */
function withEntry(
  map: ReadonlyMap<string, FriendEntry>,
  entry: FriendEntry,
): ReadonlyMap<string, FriendEntry> {
  const next = new Map<string, FriendEntry>();
  for (const [key, value] of map) {
    const sameName =
      entry.name !== undefined &&
      value.name === entry.name &&
      key !== entry.account;
    if (!sameName) next.set(key, value);
  }
  next.set(entry.account, entry);
  return next;
}

function without(
  map: ReadonlyMap<string, FriendEntry>,
  key: string | null,
): ReadonlyMap<string, FriendEntry> {
  if (key === null || !map.has(key)) return map;
  const next = new Map(map);
  next.delete(key);
  return next;
}

function setSocial(
  state: SessionState,
  patch: Partial<SocialState>,
): SessionState {
  return { ...state, social: { ...state.social, ...patch } };
}

export type SocialPacket = PacketOf<
  | "friends.list"
  | "friends.add"
  | "friends.addError"
  | "friends.remove"
  | "friends.removeError"
  | "friends.spouse"
  | "friends.notify"
  | "friends.enemyList"
  | "friends.enemyAdd"
  | "friends.enemyAddError"
  | "friends.enemyRemove"
  | "friends.enemyRemoveError"
>;

export function reduceSocial(
  state: SessionState,
  packet: SocialPacket,
): SessionState {
  const s = state.social;
  switch (packet.kind) {
    case "friends.list":
      return setSocial(state, {
        friends: toMap(packet.entries),
        loaded: { ...s.loaded, friends: true },
      });
    case "friends.enemyList":
      return setSocial(state, {
        enemies: toMap(packet.entries),
        loaded: { ...s.loaded, enemies: true },
      });
    case "friends.add":
      return setSocial(state, {
        friends: withEntry(s.friends, packet.entry),
        lastError: null,
      });
    case "friends.enemyAdd":
      return setSocial(state, {
        enemies: withEntry(s.enemies, packet.entry),
        lastError: null,
      });
    case "friends.remove":
      return setSocial(state, {
        friends: without(s.friends, s.pendingRemoval.friend),
        pendingRemoval: { ...s.pendingRemoval, friend: null },
        lastError: null,
      });
    case "friends.enemyRemove":
      return setSocial(state, {
        enemies: without(s.enemies, s.pendingRemoval.enemy),
        pendingRemoval: { ...s.pendingRemoval, enemy: null },
        lastError: null,
      });
    case "friends.addError":
      return setSocial(state, {
        lastError: { op: "add", side: "friend", code: packet.code },
      });
    case "friends.enemyAddError":
      return setSocial(state, {
        lastError: { op: "add", side: "enemy", code: packet.code },
      });
    case "friends.removeError":
      // Demonis también usa `FDEf` para los errores de enemigos (`GameClient.java:8376-8470`).
      return setSocial(state, {
        pendingRemoval: { friend: null, enemy: null },
        lastError: { op: "remove", side: "friend", code: packet.code },
      });
    case "friends.enemyRemoveError":
      return setSocial(state, {
        pendingRemoval: { friend: null, enemy: null },
        lastError: { op: "remove", side: "enemy", code: packet.code },
      });
    case "friends.spouse":
      return setSocial(state, { spouse: packet.spouse });
    case "friends.notify":
      return setSocial(state, { notifyOnConnect: packet.on });
  }
}

/**
 * `Im0143` marca al amigo como conectado (`SocketManager.java:1963-1969`): se localiza por
 * seudónimo y se completa el nombre del personaje; el resto de campos llega con el siguiente `FL`.
 */
export function reduceFriendConnect(
  state: SessionState,
  entries: readonly InfoEntry[],
): SessionState {
  let friends = state.social.friends;
  for (const info of entries) {
    if (!isConnectInfo(info)) continue;
    const who = extractConnectName(info);
    if (who === null) continue;
    const known = friends.get(who.account);
    if (known === undefined || (known.online && known.name === who.name)) {
      continue;
    }
    friends = new Map(friends).set(who.account, {
      ...known,
      online: true,
      name: who.name,
    });
  }
  return friends === state.social.friends
    ? state
    : setSocial(state, { friends });
}

/** Marca la clave pendiente de borrado (la usan las intenciones). */
export function markRemoval(
  state: SessionState,
  side: "friend" | "enemy",
  key: string | null,
): SessionState {
  return setSocial(state, {
    pendingRemoval: { ...state.social.pendingRemoval, [side]: key },
  });
}

/** Clave del mapa que corresponde a una cuenta o a un nombre de personaje. */
export function findKey(
  map: ReadonlyMap<string, FriendEntry>,
  ref: { account?: string; name?: string },
): string | null {
  if (ref.account !== undefined && map.has(ref.account)) return ref.account;
  if (ref.name !== undefined) {
    for (const [key, entry] of map) if (entry.name === ref.name) return key;
  }
  return null;
}

/** Cambia el aviso de conexión de amigos. */
export function setNotify(state: SessionState, on: boolean): SessionState {
  return setSocial(state, { notifyOnConnect: on });
}

/**
 * Emisores de amigos y enemigos (sprint 23 T3). Fuentes relativas a `02-game/src/`. El
 * selector (`%` nombre de personaje, `*` seudónimo de cuenta) lo resuelve el servidor
 * (`game/GameClient.java:6186-6270,8376-8470`).
 */
export type FriendRef =
  | { kind: "name"; value: string }
  | { kind: "account"; value: string };

export interface FriendsOut {
  /** `FL` (`game/GameClient.java:6158-6184`). */
  list(): string;
  /** `FA%<nombre>` o `FA*<cuenta>` (`game/GameClient.java:6186-6230`). */
  add(ref: FriendRef): string;
  /** `FD%<nombre>` o `FD*<cuenta>` (`game/GameClient.java:6232-6270`). */
  remove(ref: FriendRef): string;
  /** `FO+` / `FO-` (`game/GameClient.java:6158-6184`). */
  notify(on: boolean): string;
  /** `iL` (`game/GameClient.java:8362-8374`). */
  enemyList(): string;
  /** `iA%<nombre>` o `iA*<cuenta>` (`game/GameClient.java:8376-8415`). */
  enemyAdd(ref: FriendRef): string;
  /** `iD%<nombre>` o `iD*<cuenta>` (`game/GameClient.java:8417-8470`). */
  enemyRemove(ref: FriendRef): string;
}

const sel = (ref: FriendRef): string =>
  `${ref.kind === "name" ? "%" : "*"}${ref.value}`;

export const friends: FriendsOut = Object.freeze({
  list: () => "FL",
  add: (ref: FriendRef) => `FA${sel(ref)}`,
  remove: (ref: FriendRef) => `FD${sel(ref)}`,
  notify: (on: boolean) => (on ? "FO+" : "FO-"),
  enemyList: () => "iL",
  enemyAdd: (ref: FriendRef) => `iA${sel(ref)}`,
  enemyRemove: (ref: FriendRef) => `iD${sel(ref)}`,
});

/**
 * Emisores de amigos y enemigos (sprint 23 T3). Fuentes relativas a `02-game/src/`. El
 * selector (`%` nombre de personaje, `*` seudónimo de cuenta) lo resuelve el servidor
 * (`game/GameClient.java:6203-6287,8396-8490`).
 */
export type FriendRef =
  | { kind: "name"; value: string }
  | { kind: "account"; value: string };

export interface FriendsOut {
  /** `FJS`: ir junto a la pareja; `FJC+`/`FJC-`: seguirla o dejar de seguirla (`game/GameClient.java:6288-6330`). */
  joinSpouse(): string;
  followSpouse(on: boolean): string;
  /** `FL` (`game/GameClient.java:6175-6201`). */
  list(): string;
  /** `FA%<nombre>` o `FA*<cuenta>` (`game/GameClient.java:6203-6247`). */
  add(ref: FriendRef): string;
  /** `FD%<nombre>` o `FD*<cuenta>` (`game/GameClient.java:6249-6287`). */
  remove(ref: FriendRef): string;
  /** `FO+` / `FO-` (`game/GameClient.java:6175-6201`). */
  notify(on: boolean): string;
  /** `iL` (`game/GameClient.java:8382-8394`). */
  enemyList(): string;
  /** `iA%<nombre>` o `iA*<cuenta>` (`game/GameClient.java:8396-8435`). */
  enemyAdd(ref: FriendRef): string;
  /** `iD%<nombre>` o `iD*<cuenta>` (`game/GameClient.java:8437-8490`). */
  enemyRemove(ref: FriendRef): string;
}

const sel = (ref: FriendRef): string =>
  `${ref.kind === "name" ? "%" : "*"}${ref.value}`;

export const friends: FriendsOut = Object.freeze({
  joinSpouse: () => "FJS",
  followSpouse: (on: boolean) => (on ? "FJC+" : "FJC-"),
  list: () => "FL",
  add: (ref: FriendRef) => `FA${sel(ref)}`,
  remove: (ref: FriendRef) => `FD${sel(ref)}`,
  notify: (on: boolean) => (on ? "FO+" : "FO-"),
  enemyList: () => "iL",
  enemyAdd: (ref: FriendRef) => `iA${sel(ref)}`,
  enemyRemove: (ref: FriendRef) => `iD${sel(ref)}`,
});

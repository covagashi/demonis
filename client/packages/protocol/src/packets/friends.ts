import type { FamilyEntry } from "../entry";
import { fail, int, nonEmpty, rest, splitExact } from "../fields";

/**
 * Familia `friends` (sprint 23 T3): lista de amigos (`F*`) y de enemigos (`i*`). Fuentes
 * relativas a `02-game/src/`.
 *
 * Diferencias con el sprint (verificadas en el Java 1.8.102):
 * - El primer campo de cada entrada de `FL`/`iL`/`FAK` es el seudónimo de la cuenta
 *   (`Account.getPseudo()`), no un id; se llama `account` por el contrato del sprint.
 * - `iAK` lleva `Account.getName()` (el nombre de login) y no el seudónimo
 *   (`SocketManager.java:2294`), así que no coincide con la clave de `iL`.
 * - Los errores de añadir o borrar un enemigo salen casi siempre como `FDEf`
 *   (`GameClient.java:8396-8490`), salvo «ya está» (`iAEA.`); `iDE` y otros `iAE` no se emiten
 *   en Demonis, pero se parsean por simetría.
 * - `FO+`/`FO-` también llegan del servidor al entrar al mundo (`Player.java:2453`).
 */

/**
 * Entrada de `FL`, `FAK` o `iL`. Sin la parte tras el seudónimo, la cuenta no está conectada.
 * `level: null` = `?` (el otro no te tiene como amigo, `Player.java:5059-5075`).
 */
export interface FriendEntryWire {
  account: string;
  online: boolean;
  name?: string;
  level?: number | null;
  alignment?: number;
  classId?: number;
  sex?: number;
  gfx?: number;
}

/** Cónyuge de `FS`. `location` es `null` si está desconectado. */
export interface SpouseWire {
  name: string;
  gfx: number;
  /** Colores en decimal (`-1` = sin color). */
  colors: [number, number, number];
  location: { mapId: number; level: number; inFight: boolean } | null;
}

/** `FL<entradas>`: lista completa. */
export interface FriendsListPacket {
  kind: "friends.list";
  entries: FriendEntryWire[];
}

/** `FAK<entrada>`: amigo añadido (siempre conectado, `Account.java:409-442`). */
export interface FriendsAddPacket {
  kind: "friends.add";
  entry: FriendEntryWire;
}

/** `FAE<c>`: `f` no conectado, `a` ya está, `y` eres tú. */
export interface FriendsAddErrorPacket {
  kind: "friends.addError";
  code: string;
}

/** `FDK`: amigo borrado (no dice cuál). */
export interface FriendsRemovePacket {
  kind: "friends.remove";
}

/** `FDE<c>`: `f` no encontrado (también lo usan los errores de enemigos). */
export interface FriendsRemoveErrorPacket {
  kind: "friends.removeError";
  code: string;
}

/** `FS<datos>`: cónyuge; `spouse: null` si el servidor manda solo `|`. */
export interface FriendsSpousePacket {
  kind: "friends.spouse";
  spouse: SpouseWire | null;
}

/** `FO+` / `FO-`: avisos de conexión de amigos activados o no. */
export interface FriendsNotifyPacket {
  kind: "friends.notify";
  on: boolean;
}

/** `iL<entradas>`. */
export interface FriendsEnemyListPacket {
  kind: "friends.enemyList";
  entries: FriendEntryWire[];
}

/**
 * `iAK<cuenta>;2;<nombre>;36;10;0;100.FL.`: formato fijo heredado. Solo `account` (login) y
 * `name` son datos; el resto son constantes y no se exponen.
 */
export interface FriendsEnemyAddPacket {
  kind: "friends.enemyAdd";
  entry: { account: string; online: true; name: string };
}

/** `iAE<c>.`: `A` = ya está. */
export interface FriendsEnemyAddErrorPacket {
  kind: "friends.enemyAddError";
  code: string;
}

/** `iDK`. */
export interface FriendsEnemyRemovePacket {
  kind: "friends.enemyRemove";
}

/** `iDE<c>`. */
export interface FriendsEnemyRemoveErrorPacket {
  kind: "friends.enemyRemoveError";
  code: string;
}

export type FriendsPacket =
  | FriendsListPacket
  | FriendsAddPacket
  | FriendsAddErrorPacket
  | FriendsRemovePacket
  | FriendsRemoveErrorPacket
  | FriendsSpousePacket
  | FriendsNotifyPacket
  | FriendsEnemyListPacket
  | FriendsEnemyAddPacket
  | FriendsEnemyAddErrorPacket
  | FriendsEnemyRemovePacket
  | FriendsEnemyRemoveErrorPacket;

// client/Player.java:5059-5075 (parseToFriendList), 5072-5088 (parseToEnemyList)
function parseEntry(text: string, what: string): FriendEntryWire {
  const f = text.split(";");
  const account = nonEmpty(f[0], `${what}.account`);
  if (f.length === 1) return { account, online: false };
  if (f.length !== 8) {
    fail(`${what}: se esperaban 1 u 8 campos, llegaron ${f.length}`);
  }
  const level = f[3] === "?" ? null : int(f[3], `${what}.level`);
  return {
    account,
    online: true,
    name: nonEmpty(f[2], `${what}.name`),
    level,
    alignment: int(f[4], `${what}.alignment`),
    classId: int(f[5], `${what}.classId`),
    sex: int(f[6], `${what}.sex`),
    gfx: int(f[7], `${what}.gfx`),
  };
}

// client/Account.java:469-487 (parseFriendList), 528-546 (parseEnemyList)
function parseEntries(body: string, what: string): FriendEntryWire[] {
  if (body === "") return [];
  if (!body.startsWith("|")) fail(`${what}: debe empezar por |`);
  return body
    .slice(1)
    .split("|")
    .map((e, i) => parseEntry(e, `${what}[${i}]`));
}

// common/SocketManager.java:1954-1956
function parseList(line: string): FriendsListPacket {
  return {
    kind: "friends.list",
    entries: parseEntries(rest(line, "FL"), "FL"),
  };
}

// common/SocketManager.java:1971-1974; client/Account.java:409-442
function parseAdd(line: string): FriendsAddPacket {
  return {
    kind: "friends.add",
    entry: parseEntry(rest(line, "FAK"), "FAK"),
  };
}

function code(line: string, prefix: string): string {
  const body = rest(line, prefix).replace(/\.$/, "");
  if (body.length < 1) fail(`${prefix}: falta el codigo`);
  return body.charAt(0);
}

// common/SocketManager.java:1971-1974; client/Account.java:409-442
function parseAddError(line: string): FriendsAddErrorPacket {
  return { kind: "friends.addError", code: code(line, "FAE") };
}

// client/Account.java:444-457
function parseRemove(line: string): FriendsRemovePacket {
  if (line !== "FDK") fail("FDK: no debe llevar datos");
  return { kind: "friends.remove" };
}

// game/GameClient.java:6249-6287
function parseRemoveError(line: string): FriendsRemoveErrorPacket {
  return { kind: "friends.removeError", code: code(line, "FDE") };
}

// common/SocketManager.java:1957-1960; client/Player.java:6054-6083
function parseSpouse(line: string): FriendsSpousePacket {
  const f = rest(line, "FS").split("|");
  if (f[0] === "") return { kind: "friends.spouse", spouse: null };
  if (f.length !== 7 && f.length !== 9) {
    fail(`FS: se esperaban 7 o 9 campos, llegaron ${f.length}`);
  }
  const spouse: SpouseWire = {
    name: nonEmpty(f[0], "FS.name"),
    gfx: int(f[1], "FS.gfx"),
    colors: [int(f[2], "FS.c1"), int(f[3], "FS.c2"), int(f[4], "FS.c3")],
    location: null,
  };
  if (f.length === 9) {
    spouse.location = {
      mapId: int(f[5], "FS.map"),
      level: int(f[6], "FS.level"),
      inFight: f[7] === "1",
    };
  }
  return { kind: "friends.spouse", spouse };
}

// common/SocketManager.java:319-324; game/GameClient.java:6175-6201
function parseNotify(line: string): FriendsNotifyPacket {
  if (line === "FO+") return { kind: "friends.notify", on: true };
  if (line === "FO-") return { kind: "friends.notify", on: false };
  return fail("FO: se esperaba + o -");
}

// common/SocketManager.java:2307-2311
function parseEnemyList(line: string): FriendsEnemyListPacket {
  return {
    kind: "friends.enemyList",
    entries: parseEntries(rest(line, "iL"), "iL"),
  };
}

// common/SocketManager.java:2292-2298
function parseEnemyAdd(line: string): FriendsEnemyAddPacket {
  const body = rest(line, "iAK");
  if (!body.endsWith(".FL.")) fail("iAK: falta el sufijo .FL.");
  const f = splitExact(body.slice(0, -4), ";", 7, "iAK");
  return {
    kind: "friends.enemyAdd",
    entry: {
      account: nonEmpty(f[0], "iAK.account"),
      online: true,
      name: nonEmpty(f[2], "iAK.name"),
    },
  };
}

// common/SocketManager.java:2300-2304
function parseEnemyAddError(line: string): FriendsEnemyAddErrorPacket {
  return { kind: "friends.enemyAddError", code: code(line, "iAE") };
}

// client/Account.java:503-516
function parseEnemyRemove(line: string): FriendsEnemyRemovePacket {
  if (line !== "iDK") fail("iDK: no debe llevar datos");
  return { kind: "friends.enemyRemove" };
}

// common/SocketManager.java:2314-2317 (el Java no emite iDE; se parsea por simetria)
function parseEnemyRemoveError(line: string): FriendsEnemyRemoveErrorPacket {
  return { kind: "friends.enemyRemoveError", code: code(line, "iDE") };
}

/** Entradas de la familia. */
export const FRIENDS_ENTRIES: readonly FamilyEntry<FriendsPacket>[] = [
  {
    prefix: "FL",
    kind: "friends.list",
    source:
      "common/SocketManager.java:1954-1956; client/Account.java:469-487; client/Player.java:5059-5075",
    parse: parseList,
  },
  {
    prefix: "FAK",
    kind: "friends.add",
    source: "common/SocketManager.java:1971-1974; client/Account.java:409-442",
    parse: parseAdd,
  },
  {
    prefix: "FAE",
    kind: "friends.addError",
    source:
      "common/SocketManager.java:1971-1974; client/Account.java:409-442; game/GameClient.java:6203-6247",
    parse: parseAddError,
  },
  {
    prefix: "FDK",
    kind: "friends.remove",
    source: "common/SocketManager.java:1976-1979; client/Account.java:444-457",
    parse: parseRemove,
  },
  {
    prefix: "FDE",
    kind: "friends.removeError",
    source:
      "common/SocketManager.java:1976-1979; game/GameClient.java:6249-6287",
    parse: parseRemoveError,
  },
  {
    prefix: "FS",
    kind: "friends.spouse",
    source: "common/SocketManager.java:1957-1960; client/Player.java:6054-6083",
    parse: parseSpouse,
  },
  {
    prefix: "FO",
    kind: "friends.notify",
    source:
      "common/SocketManager.java:319-324; client/Player.java:2453; game/GameClient.java:6175-6201",
    parse: parseNotify,
  },
  {
    prefix: "iL",
    kind: "friends.enemyList",
    source:
      "common/SocketManager.java:2307-2311; client/Account.java:528-546; client/Player.java:5077-5093",
    parse: parseEnemyList,
  },
  {
    prefix: "iAK",
    kind: "friends.enemyAdd",
    source: "common/SocketManager.java:2292-2298; client/Account.java:489-501",
    parse: parseEnemyAdd,
  },
  {
    prefix: "iAE",
    kind: "friends.enemyAddError",
    source: "common/SocketManager.java:2300-2304; client/Account.java:499-501",
    parse: parseEnemyAddError,
  },
  {
    prefix: "iDK",
    kind: "friends.enemyRemove",
    source: "common/SocketManager.java:2314-2317; client/Account.java:503-516",
    parse: parseEnemyRemove,
  },
  {
    prefix: "iDE",
    kind: "friends.enemyRemoveError",
    source: "common/SocketManager.java:2314-2317",
    parse: parseEnemyRemoveError,
  },
];

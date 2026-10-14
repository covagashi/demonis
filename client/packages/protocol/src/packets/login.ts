import type { FamilyEntry } from "../entry";
import { flag, int, matchOrFail, nonEmpty, rest, splitExact } from "../fields";

/**
 * Familia `login`: paquetes del servidor de login (más `Af`, que también manda el game).
 * Fuentes relativas a `01-login/src/org/starloco/locos/` salvo que se diga otra cosa.
 * Formatos exactos: sprints/sprint-02-protocolo-base.md, tabla de T4.
 */

/** `HC<clave>`: clave de 32 letras `a-z` (`login/LoginClient.java:39`; `login/LoginHandler.java:80-88`). Vacía: malformed. */
export interface LoginHelloPacket {
  kind: "login.hello";
  key: string;
}

/** `AlK<0|1>` (`login/packet/AccountQueue.java:134`). */
export interface LoginOkPacket {
  kind: "login.ok";
  isGm: boolean;
}

/** Duración de un baneo temporal (`AlEk<d>|<h>|<m>`). */
export interface LoginBan {
  days: number;
  hours: number;
  minutes: number;
}

/**
 * `AlE<código>[<resto>]` (`login/packet/AccountQueue.java:46,72,93,97,104,115,122`;
 * `login/packet/Version.java:16`; `login/packet/ChooseNickName.java:19,31,37`).
 * `code` es un carácter. `version` solo con `v`; `ban` solo con `k`; si no, se omiten.
 */
export interface LoginErrorPacket {
  kind: "login.error";
  code: string;
  version?: string;
  ban?: LoginBan;
}

/**
 * `Af<pos>|<totalAbo>|<totalNoAbo>|<botón>|<serverId>`
 * (`login/packet/AccountQueue.java:130`; game `common/SocketManager.java:120-122`).
 */
export interface LoginQueuePacket {
  kind: "login.queue";
  position: number;
  totalSubscribers: number;
  totalNonSubscribers: number;
  button: number;
  serverId: number;
}

/** Una entrada de `AH`: `<id>;<estado>;<completitud>;<puedeEntrar>`. */
export interface LoginServerEntry {
  id: number;
  state: number;
  completion: number;
  /** Campo 4 igual a `"1"`. */
  canLog: boolean;
}

/** `AH` + entradas separadas por `|`; sin entradas, `servers: []` (`object/Server.java:40-45`). */
export interface LoginServersPacket {
  kind: "login.servers";
  servers: LoginServerEntry[];
}

/** Servidor con personajes en `AxK`. */
export interface LoginServerCharacters {
  id: number;
  characters: number;
}

/** `AxK<msAbono>` + (`|<serverId>,<nPersonajes>`)* (`login/packet/ServerList.java:11-28`). */
export interface LoginServerCharactersPacket {
  kind: "login.serverCharacters";
  subscriptionMs: number;
  servers: LoginServerCharacters[];
}

/**
 * `AXEr`, `AXEd`, `AXEf<id>|<id>|...` con `|` final
 * (`login/packet/ServerSelected.java:32,39,45,85-99`). `servers` vacía salvo con `f`.
 */
export interface LoginServerErrorPacket {
  kind: "login.serverError";
  code: string;
  servers: number[];
}

/**
 * `AYK<ip>:<puerto>;<ticket>` (`login/packet/ServerSelected.java:77`). En Demonis el ticket es
 * el id de cuenta (`account.getUUID()`) y el game lo lee con `Integer.parseInt`
 * (`02-game/src/game/GameClient.java:2134`); aquí se guarda como texto sin interpretar.
 */
export interface LoginGameServerPacket {
  kind: "login.gameServer";
  host: string;
  port: number;
  ticket: string;
}

export type LoginPacket =
  | LoginHelloPacket
  | LoginOkPacket
  | LoginErrorPacket
  | LoginQueuePacket
  | LoginServersPacket
  | LoginServerCharactersPacket
  | LoginServerErrorPacket
  | LoginGameServerPacket;

// login/LoginClient.java:39; login/LoginHandler.java:80-88
function parseHello(line: string): LoginHelloPacket {
  return { kind: "login.hello", key: nonEmpty(rest(line, "HC"), "HC.key") };
}

// login/packet/AccountQueue.java:134
function parseOk(line: string): LoginOkPacket {
  return { kind: "login.ok", isGm: flag(rest(line, "AlK"), "AlK.isGm") };
}

// login/packet/AccountQueue.java:46,72,93,97,104,115,122; login/packet/Version.java:16
function parseError(line: string): LoginErrorPacket {
  const body = rest(line, "AlE");
  const code = nonEmpty(body.charAt(0), "AlE.code");
  const data = body.slice(1);
  if (code === "v") {
    return {
      kind: "login.error",
      code,
      version: nonEmpty(data, "AlE.version"),
    };
  }
  if (code === "k") {
    const [days, hours, minutes] = splitExact(data, "|", 3, "AlEk");
    return {
      kind: "login.error",
      code,
      ban: {
        days: int(days, "AlEk.days"),
        hours: int(hours, "AlEk.hours"),
        minutes: int(minutes, "AlEk.minutes"),
      },
    };
  }
  return { kind: "login.error", code };
}

// login/packet/AccountQueue.java:130; common/SocketManager.java:120-122
function parseQueue(line: string): LoginQueuePacket {
  const [position, totalSubscribers, totalNonSubscribers, button, serverId] =
    splitExact(rest(line, "Af"), "|", 5, "Af");
  return {
    kind: "login.queue",
    position: int(position, "Af.position"),
    totalSubscribers: int(totalSubscribers, "Af.totalSubscribers"),
    totalNonSubscribers: int(totalNonSubscribers, "Af.totalNonSubscribers"),
    button: int(button, "Af.button"),
    serverId: int(serverId, "Af.serverId"),
  };
}

// login/object/Server.java:40-45
function parseServers(line: string): LoginServersPacket {
  const body = rest(line, "AH");
  if (body === "") return { kind: "login.servers", servers: [] };
  const servers = body.split("|").map((entry, index): LoginServerEntry => {
    const what = `AH[${index}]`;
    const [id, state, completion, canLog] = splitExact(entry, ";", 4, what);
    return {
      id: int(id, `${what}.id`),
      state: int(state, `${what}.state`),
      completion: int(completion, `${what}.completion`),
      canLog: canLog === "1",
    };
  });
  return { kind: "login.servers", servers };
}

// login/packet/ServerList.java:11-28
function parseServerCharacters(line: string): LoginServerCharactersPacket {
  const [first, ...entries] = rest(line, "AxK").split("|");
  return {
    kind: "login.serverCharacters",
    subscriptionMs: int(first, "AxK.subscriptionMs"),
    servers: entries.map((entry, index): LoginServerCharacters => {
      const what = `AxK[${index}]`;
      const [id, characters] = splitExact(entry, ",", 2, what);
      return {
        id: int(id, `${what}.id`),
        characters: int(characters, `${what}.characters`),
      };
    }),
  };
}

// login/packet/ServerSelected.java:32,39,45,85-99
function parseServerError(line: string): LoginServerErrorPacket {
  const body = rest(line, "AXE");
  const code = nonEmpty(body.charAt(0), "AXE.code");
  const servers =
    code === "f"
      ? body
          .slice(1)
          .split("|")
          .filter((id) => id !== "")
          .map((id, index) => int(id, `AXEf[${index}]`))
      : [];
  return { kind: "login.serverError", code, servers };
}

// login/packet/ServerSelected.java:77
function parseGameServer(line: string): LoginGameServerPacket {
  const m = matchOrFail(/^AYK([^:;]+):(\d+);(.+)$/, line, "AYK");
  return {
    kind: "login.gameServer",
    host: nonEmpty(m[1], "AYK.host"),
    port: int(m[2], "AYK.port"),
    ticket: nonEmpty(m[3], "AYK.ticket"),
  };
}

/** Entradas de la familia (`HC`, `AlK`, `AlE`, `Af`, `AH`, `AxK`, `AXE`, `AYK`). */
export const LOGIN_ENTRIES: readonly FamilyEntry<LoginPacket>[] = [
  {
    prefix: "HC",
    kind: "login.hello",
    source: "login/LoginClient.java:39; login/LoginHandler.java:80-88",
    parse: parseHello,
  },
  {
    prefix: "AlK",
    kind: "login.ok",
    source: "login/packet/AccountQueue.java:134",
    parse: parseOk,
  },
  {
    prefix: "AlE",
    kind: "login.error",
    source:
      "login/packet/AccountQueue.java:46,72,93,97,104,115,122; login/packet/Version.java:16; login/packet/ChooseNickName.java:19,31,37; login/packet/ServerSelected.java:65; client/Player.java:1675; common/SocketManager.java:2285-2289",
    parse: parseError,
  },
  {
    prefix: "Af",
    kind: "login.queue",
    source:
      "login/packet/AccountQueue.java:130; common/SocketManager.java:120-122",
    parse: parseQueue,
  },
  {
    prefix: "AH",
    kind: "login.servers",
    source: "object/Server.java:40-45",
    parse: parseServers,
  },
  {
    prefix: "AxK",
    kind: "login.serverCharacters",
    source: "login/packet/ServerList.java:11-28",
    parse: parseServerCharacters,
  },
  {
    prefix: "AXE",
    kind: "login.serverError",
    source: "login/packet/ServerSelected.java:32,39,45,85-99",
    parse: parseServerError,
  },
  {
    prefix: "AYK",
    kind: "login.gameServer",
    source: "login/packet/ServerSelected.java:77",
    parse: parseGameServer,
  },
];

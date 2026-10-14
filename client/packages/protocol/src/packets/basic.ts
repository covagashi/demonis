import type { FamilyEntry } from "../entry";
import { int, matchOrFail, rest } from "../fields";

/**
 * Familia `basic`. Fuentes relativas a `02-game/src/`.
 * Formatos exactos: sprints/sprint-02-protocolo-base.md, T5.
 */

/**
 * `BN[<texto>]`: acuse genérico (`common/SocketManager.java:1116-1126`). Casi siempre llega
 * pelado; `GAME_SEND_BN_OUT` añade un texto (`common/SocketManager.java:2930-2933`, llamado
 * desde `client/Player.java:7542,7546`). `text` es lo que sigue a `BN` (`""` si nada).
 */
export interface BasicNoopPacket {
  kind: "basic.noop";
  text: string;
}

/** `pong` (`quick: false`) o `qpong` (`quick: true`) (`common/SocketManager.java:976-986`). Dos entradas, un kind. */
export interface BasicPongPacket {
  kind: "basic.pong";
  quick: boolean;
}

/** `rping<carga>`: el servidor no lo emite hoy (`game/GameHandler.java:129-139`, comentado); defensivo. */
export interface BasicRpingPacket {
  kind: "basic.rping";
  payload: string;
}

/**
 * `BAT<tipo>|0||<mensaje>`; tipo 0 info, 1 error, 2 éxito; el mensaje puede contener `|`.
 * Se parsea con la regex `^BAT(\d)\|0\|\|(.*)$` (`command/administration/AdminUser.java:81-96`;
 * `common/SocketManager.java:2578-2584`).
 */
export interface BasicConsolePacket {
  kind: "basic.console";
  level: number;
  text: string;
}

export type BasicPacket =
  | BasicNoopPacket
  | BasicPongPacket
  | BasicRpingPacket
  | BasicConsolePacket;

// common/SocketManager.java:1116-1126,2930-2933; client/Player.java:7542,7546
function parseNoop(line: string): BasicNoopPacket {
  return { kind: "basic.noop", text: rest(line, "BN") };
}

// common/SocketManager.java:976-980
function parsePong(line: string): BasicPongPacket {
  rest(line, "pong");
  return { kind: "basic.pong", quick: false };
}

// common/SocketManager.java:982-986
function parseQuickPong(line: string): BasicPongPacket {
  rest(line, "qpong");
  return { kind: "basic.pong", quick: true };
}

// game/GameHandler.java:129-139 (comentado: el servidor no lo emite hoy)
function parseRping(line: string): BasicRpingPacket {
  return { kind: "basic.rping", payload: rest(line, "rping") };
}

// command/administration/AdminUser.java:81-96; common/SocketManager.java:2578-2584
function parseConsole(line: string): BasicConsolePacket {
  const m = matchOrFail(/^BAT(\d)\|0\|\|(.*)$/s, line, "BAT");
  return {
    kind: "basic.console",
    level: int(m[1], "BAT.level"),
    text: m[2] ?? "",
  };
}

/** Entradas de la familia (`BN`, `pong`, `qpong`, `rping`, `BAT`). */
export const BASIC_ENTRIES: readonly FamilyEntry<BasicPacket>[] = [
  {
    prefix: "BN",
    kind: "basic.noop",
    source:
      "common/SocketManager.java:1116-1126,2930-2933; client/Player.java:7542,7546",
    parse: parseNoop,
  },
  {
    prefix: "pong",
    kind: "basic.pong",
    source: "common/SocketManager.java:976-980",
    parse: parsePong,
  },
  {
    prefix: "qpong",
    kind: "basic.pong",
    source: "common/SocketManager.java:982-986",
    parse: parseQuickPong,
  },
  {
    prefix: "rping",
    kind: "basic.rping",
    source: "game/GameHandler.java:129-139",
    parse: parseRping,
  },
  {
    prefix: "BAT",
    kind: "basic.console",
    source:
      "command/administration/AdminUser.java:81-96; common/SocketManager.java:2578-2584",
    parse: parseConsole,
  },
];

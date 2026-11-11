import type { FamilyEntry } from "../entry";
import { fail, int, matchOrFail, rest, splitExact } from "../fields";

/**
 * Familia `basic`. Fuentes relativas a `02-game/src/`.
 * Formatos exactos: sprints/sprint-02-protocolo-base.md, T5.
 */

/**
 * `BN[<texto>]`: acuse genérico (`common/SocketManager.java:1116-1126`). Casi siempre llega
 * pelado; `GAME_SEND_BN_OUT` añade un texto (`common/SocketManager.java:2930-2933`, llamado
 * desde `client/Player.java:7547,7551`). `text` es lo que sigue a `BN` (`""` si nada).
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

/**
 * `BT<ms>`: hora de referencia del servidor, respuesta a `BD` (`game/GameClient.java:2255-2261`:
 * `Date.getTime() + 3600000`, es decir, la UTC+1 del servidor). El Flash la guarda en
 * `Basics.onReferenceTime` y de ella sale el ciclo día/noche (`docs/daynight.md`).
 */
export interface BasicServerTimePacket {
  kind: "basic.serverTime";
  ms: number;
}

/** `BD<año>|<mes 0-11>|<día>`: fecha del servidor, antes de `BT` (`game/GameClient.java:2255-2259`). */
export interface BasicDatePacket {
  kind: "basic.date";
  year: number;
  month: number;
  day: number;
}

/**
 * `HS<ticket>`: el game guarda al personaje, avisa al login del ticket (`WS`) y cierra; el cliente
 * vuelve al login con `#S` y el ticket para elegir otro personaje sin contraseña
 * (`game/GameClient.java:312-318,594-613`; login `PacketHandler.kt:31-41,131-152`).
 */
export interface BasicSwitchTicketPacket {
  kind: "basic.switchTicket";
  ticket: string;
}

/**
 * `dCK<id>_<versión>`: abre un cartel, libro, pergamino o pista (`area/map/entity/InteractiveObject.java:240-305`);
 * el texto sale de `data/docs-es.json` (etapa `docs` del pipeline). `dV`: lo cierra, eco del `dV`
 * del cliente (`game/GameClient.java:3212-3218`).
 */
export interface DocumentOpenPacket {
  kind: "document.open";
  key: string;
}
export interface DocumentClosePacket {
  kind: "document.close";
}

/**
 * `TC<id>|<versión>`: empieza un minijuego del PNJ de pago (sprint 52, H17). El cliente carga el
 * guion `<id>_<versión>` (`data/tutorials.json`, etapa `tutorials`) y al acabar contesta `TV`
 * (`other/Action.java:1283-1287`, `dofus/aks/Tutorial.as:39-46`).
 */
export interface TutorialCreatePacket {
  kind: "tutorial.create";
  /** `<id>_<versión>`, la clave del guion. */
  key: string;
  id: number;
}

/**
 * `TB`: bienvenida tras crear un personaje (sprint 53, H75). El Java la manda al crearlo y en la
 * acción -11 (`client/Player.java:756`, `common/SocketManager.java:2677-2679`,
 * `other/Action.java:168-171`); el Flash pone la cinemática 8, abre `AskGameBegin` y suena la
 * música 129 (`dofus/aks/Tutorial.as:43-54`, `DataProcessor.as:1145-1146`).
 */
export interface TutorialGameBeginPacket {
  kind: "tutorial.gameBegin";
}

/**
 * `BWK<cuenta>|<estado>|<nombre>|<área>`: respuesta a `BW` (sprint 52, H30). `estado` 1 = en el
 * mundo, 2 = en pelea; `área` -1 si no se enseña (`game/GameClient.java:2549-2572`,
 * `dofus/aks/Basics.as:476-516`).
 */
export interface BasicWhoIsPacket {
  kind: "basic.whois";
  account: string;
  state: number;
  name: string;
  area: number;
}

export type BasicPacket =
  | BasicNoopPacket
  | BasicPongPacket
  | BasicRpingPacket
  | BasicConsolePacket
  | BasicServerTimePacket
  | BasicDatePacket
  | BasicSwitchTicketPacket
  | DocumentOpenPacket
  | DocumentClosePacket
  | TutorialCreatePacket
  | TutorialGameBeginPacket
  | BasicWhoIsPacket;

// common/SocketManager.java:1116-1126,2930-2933; client/Player.java:7547,7551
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

// game/GameClient.java:2260 (GameServer.java:63-65 tiene otra variante, +2 h, que no se usa)
function parseServerTime(line: string): BasicServerTimePacket {
  return { kind: "basic.serverTime", ms: int(rest(line, "BT"), "BT.ms") };
}

// game/GameClient.java:2259 (Calendar.MONTH va de 0 a 11)
function parseDate(line: string): BasicDatePacket {
  const [year, month, day] = splitExact(rest(line, "BD"), "|", 3, "BD");
  return {
    kind: "basic.date",
    year: int(year, "BD.year"),
    month: int(month, "BD.month"),
    day: int(day, "BD.day"),
  };
}

// game/GameClient.java:599-611
function parseSwitchTicket(line: string): BasicSwitchTicketPacket {
  const ticket = rest(line, "HS");
  if (!/^SW[0-9A-Za-z_]+$/u.test(ticket)) fail("HS: ticket no válido");
  return { kind: "basic.switchTicket", ticket };
}

// area/map/entity/InteractiveObject.java:240-305
function parseDocumentOpen(line: string): DocumentOpenPacket {
  const key = rest(line, "dCK");
  if (!/^\d+_\d+$/u.test(key)) fail("dCK: se esperaba <id>_<versión>");
  return { kind: "document.open", key };
}

// game/GameClient.java:3212-3218
function parseDocumentClose(line: string): DocumentClosePacket {
  if (rest(line, "dV") !== "") fail("dV: no lleva datos");
  return { kind: "document.close" };
}

// common/SocketManager.java:2320-2323; game/GameClient.java:2549-2572
function parseWhoIs(line: string): BasicWhoIsPacket {
  const [account, state, name, area] = splitExact(
    rest(line, "BWK"),
    "|",
    4,
    "BWK",
  );
  return {
    kind: "basic.whois",
    account: account ?? "",
    state: int(state, "BWK.state"),
    name: name ?? "",
    area: int(area, "BWK.area"),
  };
}

// other/Action.java:1283-1287; dofus/aks/Tutorial.as:39-46
function parseTutorialCreate(line: string): TutorialCreatePacket {
  const [id, version] = splitExact(rest(line, "TC"), "|", 2, "TC");
  const n = int(id, "TC.id");
  if (!/^\d+$/u.test(version ?? "")) fail("TC: versión no válida");
  return { kind: "tutorial.create", key: `${n}_${version}`, id: n };
}

// common/SocketManager.java:2677-2679; dofus/aks/DataProcessor.as:1145-1146
function parseTutorialGameBegin(line: string): TutorialGameBeginPacket {
  if (rest(line, "TB") !== "") fail("TB: no lleva datos");
  return { kind: "tutorial.gameBegin" };
}

/** Entradas de la familia (`BN`, `pong`, `qpong`, `rping`, `BAT`, `BT`, `BD`, `HS`, `dCK`, `dV`, `TC`, `TB`). */
export const BASIC_ENTRIES: readonly FamilyEntry<BasicPacket>[] = [
  {
    prefix: "BN",
    kind: "basic.noop",
    source:
      "common/SocketManager.java:1116-1126,2930-2933; client/Player.java:7547,7551",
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
  {
    prefix: "BT",
    kind: "basic.serverTime",
    source: "game/GameClient.java:2255-2261",
    parse: parseServerTime,
  },
  {
    prefix: "BD",
    kind: "basic.date",
    source: "game/GameClient.java:2255-2259",
    parse: parseDate,
  },
  {
    prefix: "HS",
    kind: "basic.switchTicket",
    source: "game/GameClient.java:312-318,594-613",
    parse: parseSwitchTicket,
  },
  {
    prefix: "dCK",
    kind: "document.open",
    source: "area/map/entity/InteractiveObject.java:240-305",
    parse: parseDocumentOpen,
  },
  {
    prefix: "dV",
    kind: "document.close",
    source: "game/GameClient.java:3212-3218",
    parse: parseDocumentClose,
  },
  {
    prefix: "BWK",
    kind: "basic.whois",
    source:
      "common/SocketManager.java:2320-2323; game/GameClient.java:2549-2572",
    parse: parseWhoIs,
  },
  {
    prefix: "TC",
    kind: "tutorial.create",
    source: "other/Action.java:1283-1287",
    parse: parseTutorialCreate,
  },
  {
    prefix: "TB",
    kind: "tutorial.gameBegin",
    source:
      "common/SocketManager.java:2677-2679; client/Player.java:756; other/Action.java:168-171",
    parse: parseTutorialGameBegin,
  },
];

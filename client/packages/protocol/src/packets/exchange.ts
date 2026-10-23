import type { FamilyEntry } from "../entry";
import { fail, int, rest } from "../fields";
import { type ItemEffect, parseItemEffects } from "../items/itemString";

/**
 * Familia `exchange` (sprint 20 T4, nombres del sprint 22): intercambio entre jugadores. Fuentes
 * relativas a `02-game/src/`. Los guids de este grupo viajan en decimal.
 */

/** `ERK<idQuienPide>|<idOtro>|<tipo>`, a los dos jugadores. */
export interface ExchangeRequestPacket {
  kind: "exchange.request";
  fromId: number;
  toId: number;
  type: number;
}

/** `ERE<c>`: `O` ya en intercambio, `E` imposible, `S`, `T`, `J`, `o`, `I`. */
export interface ExchangeRequestErrorPacket {
  kind: "exchange.requestError";
  code: string;
}

/** `ECK<tipo>[|<datos>]`. */
export interface ExchangeCreatePacket {
  kind: "exchange.create";
  type: number;
  data: string | null;
}

/** Movimiento de un objeto o de kamas; `qty` = solo cambia la cantidad de la pila. */
export type ExchangeLocalMove =
  | {
      what: "item";
      op: "add";
      guid: number;
      quantity: number;
      rarity: number | null;
    }
  | { what: "item"; op: "qty"; guid: number; quantity: number }
  | { what: "item"; op: "remove"; guid: number }
  | { what: "kamas"; kamas: number };

/** `EMKO+<guid>|<cant>|<rareza>`, `EMKO+<guid>|<cantNueva>`, `EMKO-<guid>`, `EMKG<kamas>`. */
export type ExchangeLocalMovePacket = {
  kind: "exchange.localMove";
} & ExchangeLocalMove;

export type ExchangeDistantMove =
  | {
      what: "item";
      op: "add";
      guid: number;
      quantity: number;
      templateId: number;
      effects: ItemEffect[];
      rarity: number | null;
    }
  | { what: "item"; op: "qty"; guid: number; quantity: number }
  | { what: "item"; op: "remove"; guid: number }
  | { what: "kamas"; kamas: number };

/** `EmKO+<guid>|<cant>|<plantilla>|<efectos>|<rareza>`, `EmKO-<guid>`, `EmKG<kamas>`. */
export type ExchangeDistantMovePacket = {
  kind: "exchange.distantMove";
} & ExchangeDistantMove;

/** `EK<1|0>[<idJugador>]`; sin id (otros tipos de intercambio) `playerId` es `null`. */
export interface ExchangeReadyPacket {
  kind: "exchange.ready";
  ready: boolean;
  playerId: number | null;
}

/** `EV` (cancelado) o `EVa` (realizado). */
export interface ExchangeLeavePacket {
  kind: "exchange.leave";
  done: boolean;
}

export type ExchangePacket =
  | ExchangeRequestPacket
  | ExchangeRequestErrorPacket
  | ExchangeCreatePacket
  | ExchangeLocalMovePacket
  | ExchangeDistantMovePacket
  | ExchangeReadyPacket
  | ExchangeLeavePacket;

function optionalRarity(text: string | undefined, what: string): number | null {
  return text === undefined || text === "" ? null : int(text, what);
}

// common/SocketManager.java:1595-1600
function parseRequest(line: string): ExchangeRequestPacket {
  const parts = rest(line, "ERK").split("|");
  if (parts.length !== 3) {
    fail(`ERK: se esperaban 3 campos, llegaron ${parts.length}`);
  }
  return {
    kind: "exchange.request",
    fromId: int(parts[0], "ERK.fromId"),
    toId: int(parts[1], "ERK.toId"),
    type: int(parts[2], "ERK.type"),
  };
}

// common/SocketManager.java:1602-1606
function parseRequestError(line: string): ExchangeRequestErrorPacket {
  const code = rest(line, "ERE");
  if (code.length !== 1) fail("ERE: se esperaba un solo caracter");
  return { kind: "exchange.requestError", code };
}

// common/SocketManager.java:1426-1440,1608-1612
function parseCreate(line: string): ExchangeCreatePacket {
  const body = rest(line, "ECK");
  const sep = body.indexOf("|");
  const typeText = sep < 0 ? body : body.slice(0, sep);
  return {
    kind: "exchange.create",
    type: int(typeText, "ECK.type"),
    data: sep < 0 ? null : body.slice(sep + 1),
  };
}

function moveBody(
  body: string,
  what: string,
): { type: string; sign: string; parts: string[] } {
  const type = body.charAt(0);
  if (type === "G") {
    return { type, sign: "", parts: [body.slice(1)] };
  }
  if (type !== "O") fail(`${what}: tipo de movimiento invalido ${type}`);
  const sign = body.charAt(1);
  if (sign !== "+" && sign !== "-") fail(`${what}: signo invalido ${sign}`);
  return { type, sign, parts: body.slice(2).split("|") };
}

// common/SocketManager.java:1614-1621; entity/exchange/PlayerExchange.java:113-140,335-412
function parseLocalMove(line: string): ExchangeLocalMovePacket {
  const { type, sign, parts } = moveBody(rest(line, "EMK"), "EMK");
  if (type === "G") {
    return {
      kind: "exchange.localMove",
      what: "kamas",
      kamas: int(parts[0], "EMKG.kamas"),
    };
  }
  const guid = int(parts[0], "EMKO.guid");
  if (sign === "-")
    return { kind: "exchange.localMove", what: "item", op: "remove", guid };
  if (parts.length === 2) {
    return {
      kind: "exchange.localMove",
      what: "item",
      op: "qty",
      guid,
      quantity: int(parts[1], "EMKO.quantity"),
    };
  }
  if (parts.length !== 3)
    fail(`EMKO+: se esperaban 2 o 3 campos, llegaron ${parts.length}`);
  return {
    kind: "exchange.localMove",
    what: "item",
    op: "add",
    guid,
    quantity: int(parts[1], "EMKO.quantity"),
    rarity: optionalRarity(parts[2], "EMKO.rarity"),
  };
}

// common/SocketManager.java:1623-1638; entity/exchange/PlayerExchange.java:113-140,335-412
function parseDistantMove(line: string): ExchangeDistantMovePacket {
  const { type, sign, parts } = moveBody(rest(line, "EmK"), "EmK");
  if (type === "G") {
    return {
      kind: "exchange.distantMove",
      what: "kamas",
      kamas: int(parts[0], "EmKG.kamas"),
    };
  }
  const guid = int(parts[0], "EmKO.guid");
  if (sign === "-")
    return { kind: "exchange.distantMove", what: "item", op: "remove", guid };
  if (parts.length === 2) {
    return {
      kind: "exchange.distantMove",
      what: "item",
      op: "qty",
      guid,
      quantity: int(parts[1], "EmKO.quantity"),
    };
  }
  if (parts.length !== 5)
    fail(`EmKO+: se esperaban 2 o 5 campos, llegaron ${parts.length}`);
  return {
    kind: "exchange.distantMove",
    what: "item",
    op: "add",
    guid,
    quantity: int(parts[1], "EmKO.quantity"),
    templateId: int(parts[2], "EmKO.templateId"),
    effects: parseItemEffects(parts[3] ?? "", "EmKO.effects"),
    rarity: optionalRarity(parts[4], "EmKO.rarity"),
  };
}

// common/SocketManager.java:1651-1661
function parseReady(line: string): ExchangeReadyPacket {
  const body = rest(line, "EK");
  const flag = body.charAt(0);
  if (flag !== "0" && flag !== "1") fail(`EK: bandera invalida ${flag}`);
  const id = body.slice(1);
  return {
    kind: "exchange.ready",
    ready: flag === "1",
    playerId: id === "" ? null : int(id, "EK.playerId"),
  };
}

// common/SocketManager.java:1460-1464,1663-1667; entity/exchange/PlayerExchange.java:254-255
function parseLeave(line: string): ExchangeLeavePacket {
  const code = rest(line, "EV");
  if (code !== "" && code !== "a") fail(`EV: codigo invalido ${code}`);
  return { kind: "exchange.leave", done: code === "a" };
}

/** Entradas de la familia (`ERK`, `ERE`, `ECK`, `EMK`, `EmK`, `EK`, `EV`). */
export const EXCHANGE_ENTRIES: readonly FamilyEntry<ExchangePacket>[] = [
  {
    prefix: "ERK",
    kind: "exchange.request",
    source: "common/SocketManager.java:1595-1600",
    parse: parseRequest,
  },
  {
    prefix: "ERE",
    kind: "exchange.requestError",
    source: "common/SocketManager.java:1602-1606",
    parse: parseRequestError,
  },
  {
    prefix: "ECK",
    kind: "exchange.create",
    source: "common/SocketManager.java:1426-1440,1608-1612",
    parse: parseCreate,
  },
  {
    prefix: "EMK",
    kind: "exchange.localMove",
    source:
      "common/SocketManager.java:1614-1621,1641-1648; entity/exchange/PlayerExchange.java:113-140,335-412",
    parse: parseLocalMove,
  },
  {
    prefix: "EmK",
    kind: "exchange.distantMove",
    source:
      "common/SocketManager.java:1623-1638; entity/exchange/PlayerExchange.java:113-140,335-412",
    parse: parseDistantMove,
  },
  {
    prefix: "EK",
    kind: "exchange.ready",
    source: "common/SocketManager.java:1651-1661",
    parse: parseReady,
  },
  {
    prefix: "EV",
    kind: "exchange.leave",
    source:
      "common/SocketManager.java:1460-1464,1663-1667; entity/exchange/PlayerExchange.java:254-255",
    parse: parseLeave,
  },
];

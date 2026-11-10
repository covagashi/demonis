import type { ParseContext } from "../context";
import type { FamilyEntry } from "../entry";
import { fail, int, rest, splitExact } from "../fields";
import {
  type ItemEffect,
  type ItemInstance,
  itemFromFields,
  parseItemEffects,
  parseItemString,
} from "../items/itemString";
import {
  type HdvInfo,
  type HdvOffersPacket,
  parseHdvInfo,
  parseHdvOffers,
} from "./hdv";
import { type Mount, parseMountList } from "./mount";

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
  /**
   * Solo en `ECK16|<establo>~<cercado>` (sprint 24 T4; `client/Player.java:4830-4867`): las
   * monturas ya parseadas. En el resto de tipos la propiedad no existe.
   */
  mounts?: { stable: Mount[]; paddock: Mount[] };
  /**
   * Solo en `ECK10` (venta) y `ECK11` (compra) del mercadillo (sprint 25 T2;
   * `SocketManager.java:1426-1432`, `Hdv.java:70-74,262-264`). En el resto de tipos no existe.
   */
  hdv?: HdvInfo;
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

/**
 * `EmKO+<guid>|<cant>|<plantilla>|<efectos>|<rareza>`, `EmKO+<guid>|<resto>|<plantilla>|<efectos>`
 * (retirada parcial, sin rareza: `rarity` es `null`), `EmKO-<guid>`, `EmKG<kamas>`.
 */
export type ExchangeDistantMovePacket = {
  kind: "exchange.distantMove";
} & ExchangeDistantMove;

/**
 * `Ep<1|2>;<movimiento>` (sprint 48, H23): pago del taller con cliente, `1` pago y `2` pago si sale
 * bien (`entity/exchange/CraftSecure.java:132-221`). Kamas `Ep1;G<total>` a los dos; objetos
 * `Ep1;O+<guid>|<total>` al cliente (lado local) y `Ep1;O+<guid>|<total>|<plantilla>|<efectos>` al
 * artesano (lado distante, con `templateId` y `effects`); `Ep1;O-<guid>` a los dos.
 */
export type ExchangePayMovePacket = {
  kind: "exchange.payMove";
  bar: 1 | 2;
} & (
  | {
      what: "item";
      op: "add";
      guid: number;
      quantity: number;
      templateId?: number;
      effects?: ItemEffect[];
    }
  | { what: "item"; op: "remove"; guid: number }
  | { what: "kamas"; kamas: number }
);

/**
 * `ErKO+<guid>|<cant>|<plantilla>|<efectos>` (sprint 48, H23): objeto creado en la casilla común del
 * taller con cliente, a los dos (`job/JobAction.java:761-762`). `ErKO-<guid>` lo quita (AS2
 * `aks/Exchange.as`, `onCoopMovement`).
 */
export type ExchangeCoopMovePacket = {
  kind: "exchange.coopMove";
} & (
  | {
      op: "add";
      guid: number;
      quantity: number;
      templateId: number;
      effects: ItemEffect[];
    }
  | { op: "remove"; guid: number }
);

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

/** Artículo de una tienda de PNJ; `price` solo si el servidor lo manda (moneda especial). */
export interface ShopEntry {
  templateId: number;
  effects: ItemEffect[];
  price?: number;
}

/** Contenido del banco o del cofre (`EL` con tipo 5). */
export interface StorageList {
  items: ItemInstance[];
  kamas: number;
}

/**
 * `EL`, cuyo formato depende del tipo abierto (`ParseContext.exchangeType`): tipo 0 llena
 * `shop`, tipo 5 llena `storage`; con cualquier otro tipo (o sin tipo) la línea queda en
 * `raw` sin interpretar. Solo uno de los tres es distinto de `null`.
 */
export interface ExchangeListPacket {
  kind: "exchange.list";
  exchangeType: number | null;
  shop: ShopEntry[] | null;
  storage: StorageList | null;
  /** Tienda de un mercante (tipo 4) o la propia (tipo 6); sprint 47, H21. */
  merchant?: MerchantEntry[] | null;
  raw: string | null;
}

/**
 * Artículo de la tienda de un mercante (`client/Player.java:6364-6377` `parseStoreItemsList`):
 * `<guid>;<cantidad>;<plantilla>;<efectos>;<precio>;<rareza>`, separados por `|`.
 */
export interface MerchantEntry {
  guid: number;
  quantity: number;
  templateId: number;
  /** Efectos en el formato de objeto (`#`), sin interpretar. */
  effects: string;
  /** Precio por unidad. */
  price: number;
}

/** `Eq1|1|<tasa>`: tasa del modo mercante, respuesta a `Eq` (`common/SocketManager.java:2682-2684`). */
export interface ExchangeMerchantTaxPacket {
  kind: "exchange.merchantTax";
  tax: number;
}

/** Movimiento en el banco o cofre (`EsK`); `add` también sirve para fijar la cantidad restante. */
export type ExchangeStorageMove =
  | { what: "item"; op: "add"; item: ItemInstance }
  | { what: "item"; op: "remove"; guid: number }
  | { what: "kamas"; kamas: number };

/** `EsKO+<guid>|<cant>|<plantilla>|<efectos>`, `EsKO-<guid>`, `EsKG<kamasBanco>`. */
export type ExchangeStorageMovePacket = {
  kind: "exchange.storageMove";
} & ExchangeStorageMove;

/** `EBK`, `EBE`, `ESK`, `ESE`: resultado de comprar o vender a un PNJ. */
export interface ExchangeShopResultPacket {
  kind:
    | "exchange.buyOk"
    | "exchange.buyError"
    | "exchange.sellOk"
    | "exchange.sellError";
}

/** `Ew<pods>;<máximo>`: pods del inventario de la montura (`common/SocketManager.java:642-646`). */
export interface ExchangeMountPodsPacket {
  kind: "exchange.mountPods";
  pods: number;
  max: number;
}

export type ExchangePacket =
  | ExchangePayMovePacket
  | ExchangeCoopMovePacket
  | ExchangeMerchantTaxPacket
  | ExchangeMountPodsPacket
  | ExchangeListPacket
  | HdvOffersPacket
  | ExchangeStorageMovePacket
  | ExchangeShopResultPacket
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
  const type = int(typeText, "ECK.type");
  const data = sep < 0 ? null : body.slice(sep + 1);
  if (type === 16 && data !== null) {
    const [stable, paddock] = splitExact(data, "~", 2, "ECK16");
    return {
      kind: "exchange.create",
      type,
      data,
      mounts: {
        stable: parseMountList(stable),
        paddock: parseMountList(paddock),
      },
    };
  }
  if (type === 10 || type === 11) {
    return {
      kind: "exchange.create",
      type,
      data,
      hdv: parseHdvInfo(type, data),
    };
  }
  return { kind: "exchange.create", type, data };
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
  // 4 campos (sin rareza) al retirar parte de una oferta (PlayerExchange.java:379,394,408).
  if (parts.length !== 4 && parts.length !== 5)
    fail(`EmKO+: se esperaban 2, 4 o 5 campos, llegaron ${parts.length}`);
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

// entity/exchange/CraftSecure.java:132-221
function parsePayMove(line: string): ExchangePayMovePacket {
  const body = rest(line, "Ep");
  const barText = body.charAt(0);
  if ((barText !== "1" && barText !== "2") || body.charAt(1) !== ";") {
    fail(`Ep: se esperaba «1;» o «2;» y llegó ${body.slice(0, 2)}`);
  }
  const bar = barText === "1" ? 1 : 2;
  const { type, sign, parts } = moveBody(body.slice(2), "Ep");
  if (type === "G") {
    return {
      kind: "exchange.payMove",
      bar,
      what: "kamas",
      kamas: int(parts[0], "EpG.kamas"),
    };
  }
  const guid = int(parts[0], "EpO.guid");
  if (sign === "-") {
    return { kind: "exchange.payMove", bar, what: "item", op: "remove", guid };
  }
  const quantity = int(parts[1], "EpO.quantity");
  if (parts.length === 2) {
    return {
      kind: "exchange.payMove",
      bar,
      what: "item",
      op: "add",
      guid,
      quantity,
    };
  }
  if (parts.length !== 4)
    fail(`EpO+: se esperaban 2 o 4 campos, llegaron ${parts.length}`);
  return {
    kind: "exchange.payMove",
    bar,
    what: "item",
    op: "add",
    guid,
    quantity,
    templateId: int(parts[2], "EpO.templateId"),
    effects: parseItemEffects(parts[3] ?? "", "EpO.effects"),
  };
}

// job/JobAction.java:761-762
function parseCoopMove(line: string): ExchangeCoopMovePacket {
  const { type, sign, parts } = moveBody(rest(line, "ErK"), "ErK");
  if (type !== "O") fail("ErK: solo hay movimientos de objeto");
  const guid = int(parts[0], "ErKO.guid");
  if (sign === "-") return { kind: "exchange.coopMove", op: "remove", guid };
  if (parts.length !== 4)
    fail(`ErKO+: se esperaban 4 campos, llegaron ${parts.length}`);
  return {
    kind: "exchange.coopMove",
    op: "add",
    guid,
    quantity: int(parts[1], "ErKO.quantity"),
    templateId: int(parts[2], "ErKO.templateId"),
    effects: parseItemEffects(parts[3] ?? "", "ErKO.effects"),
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

// entity/npc/NpcTemplate.java:273-279 (`EL<plantilla decimal>;<efectos>[;<precio>]|...`). En la
// 1.8.102 real no hay `|` final ni precio: `EL6857;6e#1#0#0#0d0+2|311;|6765;|` (sprint 22 T1).
function parseShop(body: string): ShopEntry[] {
  const entries: ShopEntry[] = [];
  for (const chunk of body.split("|")) {
    if (chunk === "") continue;
    const parts = chunk.split(";");
    if (parts.length > 3) fail(`EL tienda: demasiados campos en ${chunk}`);
    const entry: ShopEntry = {
      templateId: int(parts[0], "EL.templateId"),
      effects: parseItemEffects(parts[1] ?? "", "EL.effects"),
    };
    if ((parts[2] ?? "") !== "") entry.price = int(parts[2], "EL.price");
    entries.push(entry);
  }
  return entries;
}

// client/Player.java:4576 (parseBankPacket); Trunk.java:198-206 (`EL` + `O<objeto>;`... + `G<kamas>`). El objeto
// ya acaba en `;`, así que cada entrada termina en `;;` y al partir salen vacíos que se ignoran.
function parseStorage(body: string): StorageList {
  const items: ItemInstance[] = [];
  let kamas = 0;
  for (const piece of body.split(";")) {
    if (piece === "") continue;
    const tag = piece.charAt(0);
    if (tag === "O") items.push(parseItemString(piece.slice(1)));
    else if (tag === "G") kamas = int(piece.slice(1), "EL.kamas");
    else fail(`EL banco: entrada desconocida ${piece}`);
  }
  return { items, kamas };
}

// client/Player.java:6364-6377
function parseMerchant(body: string): MerchantEntry[] {
  if (body === "") return [];
  return body.split("|").map((entry): MerchantEntry => {
    const f = entry.split(";");
    if (f.length < 5) fail("EL mercante: artículo mal formado");
    return {
      guid: int(f[0], "EL.guid"),
      quantity: int(f[1], "EL.quantity"),
      templateId: int(f[2], "EL.templateId"),
      effects: f[3] ?? "",
      price: int(f[4], "EL.price"),
    };
  });
}

// common/SocketManager.java:1443,1853,1859,2471
function parseList(
  line: string,
  ctx: ParseContext,
): ExchangeListPacket | HdvOffersPacket {
  const body = rest(line, "EL");
  const exchangeType = ctx.exchangeType ?? null;
  // Modo venta del mercadillo (sprint 25 T2): ofertas propias.
  if (exchangeType === 10) return parseHdvOffers(body);
  const packet: ExchangeListPacket = {
    kind: "exchange.list",
    exchangeType,
    shop: null,
    storage: null,
    raw: null,
  };
  if (exchangeType === 0) packet.shop = parseShop(body);
  // Banco (5) y botín del recaudador (8, `entity/Collector.java:486-494`, mismo formato).
  else if (exchangeType === 4 || exchangeType === 6) {
    packet.merchant = parseMerchant(body);
  } else if (exchangeType === 5 || exchangeType === 8 || exchangeType === 15) {
    packet.storage = parseStorage(body);
  } else packet.raw = body;
  return packet;
}

// common/SocketManager.java:1898-1899; client/Player.java:4603-4765 (guid y plantilla decimales)
function parseStorageMove(line: string): ExchangeStorageMovePacket {
  const { type, sign, parts } = moveBody(rest(line, "EsK"), "EsK");
  if (type === "G") {
    return {
      kind: "exchange.storageMove",
      what: "kamas",
      kamas: int(parts[0], "EsKG.kamas"),
    };
  }
  const guid = int(parts[0], "EsKO.guid");
  if (sign === "-") {
    return { kind: "exchange.storageMove", what: "item", op: "remove", guid };
  }
  if (parts.length < 4) {
    fail(`EsKO+: se esperaban 4 campos, llegaron ${parts.length}`);
  }
  return {
    kind: "exchange.storageMove",
    what: "item",
    op: "add",
    item: itemFromFields({
      guid,
      templateId: int(parts[2], "EsKO.templateId"),
      quantity: int(parts[1], "EsKO.quantity"),
      position: -1,
      effects: parts[3] ?? "",
      rarity: null,
    }),
  };
}

function shopResult(kind: ExchangeShopResultPacket["kind"]) {
  return (): ExchangeShopResultPacket => ({ kind });
}

/** Entradas de la familia (`ERK`, `ERE`, `ECK`, `EL`, `EMK`, `EmK`, `EsK`, `EK`, `EV`, `EBK`...). */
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
    prefix: "Ep",
    kind: "exchange.payMove",
    source: "entity/exchange/CraftSecure.java:132-221",
    parse: parsePayMove,
  },
  {
    prefix: "ErK",
    kind: "exchange.coopMove",
    source: "job/JobAction.java:761-762",
    parse: parseCoopMove,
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
  {
    prefix: "EL",
    kind: "exchange.list",
    also: ["exchange.hdvOffers"],
    source:
      "common/SocketManager.java:1443,1853,1859,2470-2486; entity/npc/NpcTemplate.java:273-279",
    parse: parseList,
  },
  {
    prefix: "Eq",
    kind: "exchange.merchantTax",
    source:
      "common/SocketManager.java:2682-2684; game/GameClient.java:5176-5209",
    parse: (line: string): ExchangeMerchantTaxPacket => {
      const f = rest(line, "Eq").split("|");
      if (f.length !== 3) fail("Eq: se esperaba 1|1|<tasa>");
      return { kind: "exchange.merchantTax", tax: int(f[2], "Eq.tax") };
    },
  },
  {
    prefix: "Ew",
    kind: "exchange.mountPods",
    source:
      "common/SocketManager.java:642-646; entity/mount/Mount.java:1031-1104",
    parse: (line: string): ExchangeMountPodsPacket => {
      const [pods, max] = splitExact(rest(line, "Ew"), ";", 2, "Ew");
      return {
        kind: "exchange.mountPods",
        pods: int(pods, "Ew.pods"),
        max: int(max, "Ew.max"),
      };
    },
  },
  {
    prefix: "EsK",
    kind: "exchange.storageMove",
    source: "common/SocketManager.java:1898-1899; client/Player.java:4603-4765",
    parse: parseStorageMove,
  },
  {
    prefix: "EBK",
    kind: "exchange.buyOk",
    source: "common/SocketManager.java:1486-1522",
    parse: shopResult("exchange.buyOk"),
  },
  {
    prefix: "EBE",
    kind: "exchange.buyError",
    source: "common/SocketManager.java:1486-1522",
    parse: shopResult("exchange.buyError"),
  },
  {
    prefix: "ESK",
    kind: "exchange.sellOk",
    source: "common/SocketManager.java:1486-1522",
    parse: shopResult("exchange.sellOk"),
  },
  {
    prefix: "ESE",
    kind: "exchange.sellError",
    source: "common/SocketManager.java:1486-1522",
    parse: shopResult("exchange.sellError"),
  },
];

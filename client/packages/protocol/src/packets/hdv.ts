import type { ParseContext } from "../context";
import type { FamilyEntry } from "../entry";
import { fail, flag, int, rest, splitAtLeast, splitExact } from "../fields";
import {
  type ItemEffect,
  type ItemRarity,
  parseEffectsWithRarity,
  parseItemEffects,
} from "../items/itemString";

/**
 * Familia `hdv` (sprint 25 T2): mercadillo nativo (`EH*`, `EL` y `EmK+/-` del modo venta, `ECK10` y
 * `ECK11`) y las extensiones de Demonis `YHV` (mis ventas), `YHM` (estadísticas) e `YIS`
 * (panoplia). Formatos verificados con `fixtures/golden/hdv/` y `sprints/reports/sprint-25-t1.md`.
 * Fuentes relativas a `02-game/src/`. Los ids de línea y de modelo viajan en decimal.
 */

/** Lote de una oferta: unidades de la pila (el servidor lo manda como 1, 10 o 100). */
export type HdvLot = 1 | 10 | 100;

/** Lotes en el orden de los precios de una línea (x1, x10, x100). */
export const HDV_LOTS: readonly [1, 10, 100] = [1, 10, 100];

/**
 * `ECK10` (venta) o `ECK11` (compra):
 * `ECK1x|1,10,100;<tipos>;<tasa con punto>;<nivelMax>;<máxObjetosCuenta>;-1;<horasDeVenta>`
 * (`SocketManager.java:1426-1432`, `Hdv.java:70-74,262-264`). `tax` es la tasa en porcentaje
 * (1.0 = 1 %).
 */
export interface HdvInfo {
  mode: "buy" | "sell";
  lots: number[];
  types: number[];
  tax: number;
  levelMax: number;
  maxAccountItems: number;
  sellHours: number;
}

/**
 * Línea del HDV (`EHl` y `EHm+`): `<idLínea>;<efectos>;<p1>;<p10>;<p100>;<idModelo>`. `prices`
 * son los precios del lote x1, x10 y x100 (`null` = sin ese lote). `templateId` es el último
 * campo: el modelo del objeto, salvo en las almas, donde es la piedra de captura y el id del
 * paquete (`EHl<id>`) es el del monstruo (sprint 25 T1, `HdvLine.java:132-141`). `effects` va sin
 * `f186`, que se devuelve en `rarity`.
 */
export interface HdvLine {
  lineId: number;
  templateId: number;
  effects: ItemEffect[];
  rarity: ItemRarity;
  prices: [number | null, number | null, number | null];
}

/**
 * Oferta propia en modo venta (`EL` y `EmK+`):
 * `<idLínea>;<lote>;<idModelo>;<efectos>;<precio del lote>;<horas>` (`HdvEntry.java:74-89`).
 * `hours` vale 350 siempre en Demonis («tiempo restante» fijo).
 */
export interface HdvOffer {
  lineId: number;
  lot: HdvLot;
  templateId: number;
  effects: ItemEffect[];
  rarity: ItemRarity;
  price: number;
  hours: number;
}

/** `EHL<tipo>|<id>;<id>…`: modelos de una categoría (monstruos en las almas 85, 124 y 125). */
export interface HdvTemplatesPacket {
  kind: "exchange.hdvTemplates";
  type: number;
  templates: number[];
}

/** `EHl<id>|<línea>|<línea>…`. `templateId` es `null` si llega `EHl` a secas (modelo vacío). */
export interface HdvLinesPacket {
  kind: "exchange.hdvLines";
  templateId: number | null;
  lines: HdvLine[];
}

/** `EHP<id>|<precioMedio>`. */
export interface HdvPricePacket {
  kind: "exchange.hdvPrice";
  templateId: number;
  average: number;
}

/** `EHm-<idLínea>` o `EHm+<línea con '|'>` tras una compra. */
export type HdvLineUpdatePacket = {
  kind: "exchange.hdvLineUpdate";
} & ({ op: "-"; lineId: number } | { op: "+"; line: HdvLine });

/** `EHM-<id>` (el modelo ya no tiene ofertas) o `EHM+<id>`. */
export interface HdvTemplateUpdatePacket {
  kind: "exchange.hdvTemplateUpdate";
  op: "+" | "-";
  templateId: number;
}

/** `EHSK` (encontrado, seguido de `EHL`, `EHP` y `EHl`) o `EHS` a secas. */
export interface HdvSearchPacket {
  kind: "exchange.hdvSearch";
  found: boolean;
}

/** `EL` con el intercambio de tipo 10 abierto: ofertas propias, separadas por `|`. */
export interface HdvOffersPacket {
  kind: "exchange.hdvOffers";
  offers: HdvOffer[];
}

/** `EmK+<idLínea>|<lote>|<idModelo>|<efectos>|<precio>|<horas>`: respuesta a `EMO+`. */
export interface HdvOfferAddedPacket {
  kind: "exchange.hdvOfferAdded";
  offer: HdvOffer;
}

/** `EmK-<idOferta>`: respuesta a `EMO-`. */
export interface HdvOfferRemovedPacket {
  kind: "exchange.hdvOfferRemoved";
  offerId: number;
}

/** Fila de ventas de `YHV` y `YHM … H`: `<idModelo>~<nombre>~<cantidad>~<kamas>~<fechaMs>`. */
export interface HdvSaleRow {
  templateId: number;
  /** Nombre ya decodificado (`decodeURIComponent`). */
  name: string;
  quantity: number;
  kamas: number;
  /** Milisegundos desde 1970 (UTC). */
  at: number;
}

export type HdvHistoryStatus = "ok" | "busy" | "unavailable";

/**
 * `YHV|<req>|<idPersonaje>|<pág>|ok|<desdeMs>|<más>|<filas>` o `…|busy` o `…|unavailable`
 * (`HdvHistoryProtocol.java:15-33`). `since`, `more` y `rows` solo existen con `status: "ok"`.
 */
export interface HdvHistoryPacket {
  kind: "demonis.hdvHistory";
  reqId: number;
  playerId: number;
  page: number;
  status: HdvHistoryStatus;
  since?: number;
  more?: boolean;
  rows?: HdvSaleRow[];
}

export type HdvMarketStatus = "ok" | "busy" | "invalid" | "unavailable";

/** Cubeta de `YHM … M`: `<inicio>~<unidades>~<kamas>~<últimaMs>` (1 h con 1 día, 1 día con 7 o 30). */
export interface HdvMarketBucket {
  start: number;
  units: number;
  kamas: number;
  last: number;
}

/**
 * `YHM|<req>|<idPersonaje>|H|ok|<desde>|<más>|<filas>|<ventas>|<unidades>|<kamas>` (modo `H`) o
 * `YHM|<req>|<idPersonaje>|M|ok|<desde>|<hasta>|<cubetas>` (modo `M`); `status` puede ser también
 * `busy`, `invalid` o `unavailable` (`HdvMarketProtocol.java:13-38`). Con `status !== "ok"` no
 * hay más campos. Los campos de cada modo solo existen en él.
 */
export interface HdvMarketPacket {
  kind: "demonis.hdvMarket";
  reqId: number;
  playerId: number;
  mode: "H" | "M";
  status: HdvMarketStatus;
  since?: number;
  more?: boolean;
  rows?: HdvSaleRow[];
  sales?: number;
  units?: number;
  kamas?: number;
  until?: number;
  buckets?: HdvMarketBucket[];
}

/** Escalón de una panoplia: `<piezas>~<efectos>`. Los escalones sin bono tienen `effects: []`. */
export interface ItemSetTier {
  pieces: number;
  effects: ItemEffect[];
}

export type ItemSetStatus = "ok" | "none" | "missing" | "busy";

/**
 * `YIS|<req>|<idPersonaje>|<idModelo>|ok|<pedida>|<efectiva>|<activas>|<mixta>|<escalones>|<cond>`,
 * `…|none`, `…|missing` o `…|busy` (`ItemSetPreview.java:15-58`). Con `status !== "ok"` solo hay
 * `reqId`, `playerId`, `templateId` y `status`.
 */
export interface ItemSetPacket {
  kind: "demonis.itemSet";
  reqId: number;
  playerId: number;
  templateId: number;
  status: ItemSetStatus;
  requestedSet?: number;
  effectiveSet?: number;
  active?: number;
  mixed?: boolean;
  tiers?: ItemSetTier[];
  conditional?: ItemSetTier[];
}

export type HdvPacket =
  | HdvTemplatesPacket
  | HdvLinesPacket
  | HdvPricePacket
  | HdvLineUpdatePacket
  | HdvTemplateUpdatePacket
  | HdvSearchPacket
  | HdvOffersPacket
  | HdvOfferAddedPacket
  | HdvOfferRemovedPacket
  | HdvHistoryPacket
  | HdvMarketPacket
  | ItemSetPacket;

function optionalPrice(text: string | undefined, what: string): number | null {
  return text === undefined || text === "" ? null : int(text, what);
}

/** `ECK10|…` o `ECK11|…` (`SocketManager.java:1426-1432`, `Hdv.java:70-74,262-264`). */
export function parseHdvInfo(type: number, data: string | null): HdvInfo {
  if (data === null) fail("ECK HDV: faltan los datos");
  const [lots, types, tax, levelMax, maxItems, , hours] = splitExact(
    data,
    ";",
    7,
    "ECK HDV",
  );
  if (!/^\d+(\.\d+)?$/.test(tax)) fail(`ECK HDV: tasa invalida ${tax}`);
  return {
    mode: type === 11 ? "buy" : "sell",
    lots: lots === "" ? [] : lots.split(",").map((l) => int(l, "ECK.lot")),
    types: types === "" ? [] : types.split(",").map((t) => int(t, "ECK.type")),
    tax: Number(tax),
    levelMax: int(levelMax, "ECK.levelMax"),
    maxAccountItems: int(maxItems, "ECK.maxAccountItems"),
    sellHours: int(hours, "ECK.sellHours"),
  };
}

function lineFromFields(
  lineId: string,
  effects: string,
  p1: string,
  p10: string,
  p100: string,
  templateId: string,
): HdvLine {
  const { effects: list, rarity } = parseEffectsWithRarity(
    effects,
    "HDV.effects",
  );
  return {
    lineId: int(lineId, "HDV.lineId"),
    templateId: int(templateId, "HDV.templateId"),
    effects: list,
    rarity,
    prices: [
      optionalPrice(p1, "HDV.p1"),
      optionalPrice(p10, "HDV.p10"),
      optionalPrice(p100, "HDV.p100"),
    ],
  };
}

function hdvLot(text: string, what: string): HdvLot {
  const lot = int(text, what);
  if (lot !== 1 && lot !== 10 && lot !== 100) {
    fail(`${what}: lote invalido ${lot}`);
  }
  return lot;
}

function offerFromFields(parts: readonly string[], what: string): HdvOffer {
  if (parts.length !== 6) {
    fail(`${what}: se esperaban 6 campos, llegaron ${parts.length}`);
  }
  const [lineId, lot, templateId, effects, price, hours] = parts as [
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  const { effects: list, rarity } = parseEffectsWithRarity(
    effects,
    `${what}.effects`,
  );
  return {
    lineId: int(lineId, `${what}.lineId`),
    lot: hdvLot(lot, `${what}.lot`),
    templateId: int(templateId, `${what}.templateId`),
    effects: list,
    rarity,
    price: int(price, `${what}.price`),
    hours: int(hours, `${what}.hours`),
  };
}

// hdv/HdvLine.java:132-141 (`EHl`); souls: hdv/Hdv.java:236-246
function parseLine(chunk: string): HdvLine {
  const [lineId, effects, p1, p10, p100, templateId] = splitExact(
    chunk,
    ";",
    6,
    "EHl.line",
  );
  return lineFromFields(lineId, effects, p1, p10, p100, templateId);
}

// common/SocketManager.java:2451-2460; game/GameClient.java:3658-3695
function parseTemplates(line: string): HdvTemplatesPacket {
  const [type, list] = splitExact(rest(line, "EHL"), "|", 2, "EHL");
  return {
    kind: "exchange.hdvTemplates",
    type: int(type, "EHL.type"),
    templates:
      list === "" ? [] : list.split(";").map((t) => int(t, "EHL.template")),
  };
}

// hdv/HdvTemplate.java:58-68; common/SocketManager.java:2442-2446
function parseLines(line: string): HdvLinesPacket {
  const body = rest(line, "EHl");
  if (body === "")
    return { kind: "exchange.hdvLines", templateId: null, lines: [] };
  const [id, ...chunks] = body.split("|");
  return {
    kind: "exchange.hdvLines",
    templateId: int(id, "EHl.template"),
    lines: chunks.filter((c) => c !== "").map(parseLine),
  };
}

// common/SocketManager.java:2433-2440
function parsePrice(line: string): HdvPricePacket {
  const [id, average] = splitExact(rest(line, "EHP"), "|", 2, "EHP");
  return {
    kind: "exchange.hdvPrice",
    templateId: int(id, "EHP.template"),
    average: int(average, "EHP.average"),
  };
}

// common/SocketManager.java:2419-2424; game/GameClient.java:3610-3615; hdv/HdvLine.java:155-161
function parseLineUpdate(line: string): HdvLineUpdatePacket {
  const body = rest(line, "EHm");
  const sign = body.charAt(0);
  const data = body.slice(1);
  if (sign === "-") {
    return {
      kind: "exchange.hdvLineUpdate",
      op: "-",
      lineId: int(data, "EHm.lineId"),
    };
  }
  if (sign !== "+") fail(`EHm: signo invalido ${sign}`);
  const [lineId, tpl, effects, p1, p10, p100, tpl2] = splitExact(
    data,
    "|",
    7,
    "EHm+",
  );
  if (tpl !== tpl2) fail("EHm+: los dos ids de modelo no coinciden");
  return {
    kind: "exchange.hdvLineUpdate",
    op: "+",
    line: lineFromFields(lineId, effects, p1, p10, p100, tpl),
  };
}

// common/SocketManager.java:2426-2431; game/GameClient.java:3639,3647,3737
function parseTemplateUpdate(line: string): HdvTemplateUpdatePacket {
  const body = rest(line, "EHM");
  const sign = body.charAt(0);
  if (sign !== "+" && sign !== "-") fail(`EHM: signo invalido ${sign}`);
  return {
    kind: "exchange.hdvTemplateUpdate",
    op: sign,
    templateId: int(body.slice(1), "EHM.template"),
  };
}

// game/GameClient.java:3696-3740
function parseSearch(line: string): HdvSearchPacket {
  const body = rest(line, "EHS");
  if (body !== "" && body !== "K") fail(`EHS: sufijo invalido ${body}`);
  return { kind: "exchange.hdvSearch", found: body === "K" };
}

/**
 * `EL` del modo venta (`ExchangeListPacket` lo delega aquí cuando `ParseContext.exchangeType` es
 * 10): `<idLínea>;<lote>;<idModelo>;<efectos>;<precio>;<horas>` separadas por `|`
 * (`SocketManager.java:2470-2486`, `HdvEntry.java:74-80`).
 */
export function parseHdvOffers(body: string): HdvOffersPacket {
  return {
    kind: "exchange.hdvOffers",
    offers: body
      .split("|")
      .filter((c) => c !== "")
      .map((chunk) => offerFromFields(chunk.split(";"), "EL.offer")),
  };
}

// game/GameClient.java:4817; common/SocketManager.java:1633-1640; hdv/HdvEntry.java:82-89
function parseOfferAdded(line: string): HdvOfferAddedPacket {
  return {
    kind: "exchange.hdvOfferAdded",
    offer: offerFromFields(rest(line, "EmK+").split("|"), "EmK+"),
  };
}

// game/GameClient.java:4724; common/SocketManager.java:1633-1640
function parseOfferRemoved(line: string): HdvOfferRemovedPacket {
  return {
    kind: "exchange.hdvOfferRemoved",
    offerId: int(rest(line, "EmK-"), "EmK-.offerId"),
  };
}

function decodeName(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return fail(`HDV: nombre mal codificado ${text}`);
  }
}

// feature/hdv/HdvHistoryProtocol.java:29-33
function parseSaleRows(text: string, what: string): HdvSaleRow[] {
  if (text === "") return [];
  return text.split("!").map((chunk) => {
    const [tpl, name, qty, kamas, at] = splitExact(chunk, "~", 5, what);
    return {
      templateId: int(tpl, `${what}.template`),
      name: decodeName(name),
      quantity: int(qty, `${what}.quantity`),
      kamas: int(kamas, `${what}.kamas`),
      at: int(at, `${what}.at`),
    };
  });
}

// feature/hdv/HdvHistoryProtocol.java:15-33
function parseHistory(line: string): HdvHistoryPacket {
  const [req, pid, page, status, ...tail] = splitAtLeast(
    rest(line, "YHV|"),
    "|",
    4,
    "YHV",
  );
  const base = {
    kind: "demonis.hdvHistory" as const,
    reqId: int(req, "YHV.reqId"),
    playerId: int(pid, "YHV.playerId"),
    page: int(page, "YHV.page"),
  };
  if (status === "busy" || status === "unavailable") {
    return { ...base, status };
  }
  if (status !== "ok") fail(`YHV: estado invalido ${status}`);
  const [since, more, rows = ""] = tail;
  return {
    ...base,
    status,
    since: int(since, "YHV.since"),
    more: flag(more, "YHV.more"),
    rows: parseSaleRows(rows, "YHV.row"),
  };
}

// feature/hdv/HdvMarketProtocol.java:13-38; HdvSaleStore.java:142-196
function parseMarket(line: string): HdvMarketPacket {
  const [req, pid, mode, status, ...tail] = splitAtLeast(
    rest(line, "YHM|"),
    "|",
    4,
    "YHM",
  );
  if (mode !== "H" && mode !== "M") fail(`YHM: modo invalido ${mode}`);
  const base = {
    kind: "demonis.hdvMarket" as const,
    reqId: int(req, "YHM.reqId"),
    playerId: int(pid, "YHM.playerId"),
    mode: mode as "H" | "M",
  };
  if (status === "busy" || status === "invalid" || status === "unavailable") {
    return { ...base, status };
  }
  if (status !== "ok") fail(`YHM: estado invalido ${status}`);
  if (mode === "H") {
    const [since, more, rows, sales, units, kamas] = splitExact(
      tail.join("|"),
      "|",
      6,
      "YHM.H",
    );
    return {
      ...base,
      status,
      since: int(since, "YHM.since"),
      more: flag(more, "YHM.more"),
      rows: parseSaleRows(rows, "YHM.row"),
      sales: int(sales, "YHM.sales"),
      units: int(units, "YHM.units"),
      kamas: int(kamas, "YHM.kamas"),
    };
  }
  const [since, until, buckets] = splitExact(tail.join("|"), "|", 3, "YHM.M");
  return {
    ...base,
    status,
    since: int(since, "YHM.since"),
    until: int(until, "YHM.until"),
    buckets:
      buckets === ""
        ? []
        : buckets.split("!").map((chunk) => {
            const [start, units, kamas, last] = splitExact(
              chunk,
              "~",
              4,
              "YHM.bucket",
            );
            return {
              start: int(start, "YHM.start"),
              units: int(units, "YHM.units"),
              kamas: int(kamas, "YHM.kamas"),
              last: int(last, "YHM.last"),
            };
          }),
  };
}

function parseTiers(text: string, what: string): ItemSetTier[] {
  if (text === "") return [];
  return text.split("!").map((chunk) => {
    const [pieces, effects] = splitExact(chunk, "~", 2, what);
    return {
      pieces: int(pieces, `${what}.pieces`),
      effects: parseItemEffects(effects, `${what}.effects`),
    };
  });
}

// object/ItemSetPreview.java:15-58
function parseItemSet(line: string): ItemSetPacket {
  const [req, pid, tpl, status, ...tail] = splitAtLeast(
    rest(line, "YIS|"),
    "|",
    4,
    "YIS",
  );
  const base = {
    kind: "demonis.itemSet" as const,
    reqId: int(req, "YIS.reqId"),
    playerId: int(pid, "YIS.playerId"),
    templateId: int(tpl, "YIS.template"),
  };
  if (status === "none" || status === "missing" || status === "busy") {
    return { ...base, status };
  }
  if (status !== "ok") fail(`YIS: estado invalido ${status}`);
  const [requested, effective, active, mixed, tiers, conditional = ""] =
    splitExact(tail.join("|"), "|", 6, "YIS.ok");
  return {
    ...base,
    status,
    requestedSet: int(requested, "YIS.requested"),
    effectiveSet: int(effective, "YIS.effective"),
    active: int(active, "YIS.active"),
    mixed: flag(mixed, "YIS.mixed"),
    tiers: parseTiers(tiers, "YIS.tier"),
    conditional: parseTiers(conditional, "YIS.conditional"),
  };
}

const HDV_SOURCE =
  "common/SocketManager.java:2419-2486; game/GameClient.java:3530-3740";

function entry(
  prefix: string,
  kind: HdvPacket["kind"],
  source: string,
  parse: (line: string, ctx: ParseContext) => HdvPacket,
): FamilyEntry<HdvPacket> {
  return { prefix, kind, source, parse };
}

/** Entradas de la familia (`EHL`, `EHl`, `EHP`, `EHm`, `EHM`, `EHS`, `EmK+`, `EmK-`, `YHV`, `YHM`, `YIS`). */
export const HDV_ENTRIES: readonly FamilyEntry<HdvPacket>[] = [
  entry("EHL", "exchange.hdvTemplates", HDV_SOURCE, parseTemplates),
  entry("EHl", "exchange.hdvLines", HDV_SOURCE, parseLines),
  entry("EHP", "exchange.hdvPrice", HDV_SOURCE, parsePrice),
  entry("EHm", "exchange.hdvLineUpdate", HDV_SOURCE, parseLineUpdate),
  entry("EHM", "exchange.hdvTemplateUpdate", HDV_SOURCE, parseTemplateUpdate),
  entry("EHS", "exchange.hdvSearch", HDV_SOURCE, parseSearch),
  entry(
    "EmK+",
    "exchange.hdvOfferAdded",
    "game/GameClient.java:4817; hdv/HdvEntry.java:82-89",
    parseOfferAdded,
  ),
  entry(
    "EmK-",
    "exchange.hdvOfferRemoved",
    "game/GameClient.java:4724; common/SocketManager.java:1633-1640",
    parseOfferRemoved,
  ),
  entry(
    "YHV|",
    "demonis.hdvHistory",
    "feature/hdv/HdvHistoryProtocol.java:15-33",
    parseHistory,
  ),
  entry(
    "YHM|",
    "demonis.hdvMarket",
    "feature/hdv/HdvMarketProtocol.java:13-38",
    parseMarket,
  ),
  entry(
    "YIS|",
    "demonis.itemSet",
    "object/ItemSetPreview.java:15-58",
    parseItemSet,
  ),
];

import { wireInt } from "./numbers";

/**
 * Emisores del mercadillo (sprint 25 T2). Fuentes relativas a `02-game/src/`. En todos los
 * emisores `lot` es el tamaño del lote en unidades (1, 10 o 100); el Java usa el código 1, 2 o 3
 * (`GameClient.java:3572-3583`, `:4685-4700`) y la conversión se hace aquí. Lanzan `RangeError` si
 * un argumento sale del rango que acepta el servidor (que en esos casos calla).
 */

/** Días que acepta `YHM` (`HdvSaleStore.java:142-196`). */
export type HdvDays = 1 | 7 | 30;

/** Origen de `YHM … M`: 0 jugadores, 1 HDV automático, 2 ambos (`HdvSaleStore.java:177`). */
export type HdvSource = 0 | 1 | 2;

export interface HdvOut {
  /**
   * `ER11` (compra) o `ER10` (venta): abre el mercadillo. Con el otro modo abierto el servidor
   * cierra ese intercambio (`EV`) y abre este (`game/GameClient.java:5627-5630, 5694-5699`).
   */
  open(mode: "buy" | "sell"): string;
  /** `EHT<tipo>`: modelos de una categoría (`game/GameClient.java:3658-3695`). */
  types(type: number): string;
  /** `EHl<id>`: líneas de un modelo (`game/GameClient.java:3626-3650`). */
  lines(templateId: number): string;
  /** `EHP<id>`: precio medio (`game/GameClient.java:3651-3657`). */
  price(templateId: number): string;
  /** `EHB<idLínea>|<código de lote>|<precio>`: comprar (`game/GameClient.java:3572-3620`). */
  buy(lineId: number, lot: number, price: number): string;
  /** `EHS<tipo>|<id>`: buscar un modelo en su categoría (`game/GameClient.java:3696-3740`). */
  search(type: number, templateId: number): string;
  /** `EMO+<guid>|<código de lote>|<precio del lote>`: poner a la venta (`game/GameClient.java:4740-4763`). */
  sell(guid: number, lot: number, price: number): string;
  /** `EMO-<idOferta>|<cantidad>`: retirar (`game/GameClient.java:4709-4739`). */
  withdraw(offerId: number, quantity: number): string;
  /** `YHV|<req>|<pág>` (`feature/hdv/HdvHistoryProtocol.java:15-33`). */
  history(reqId: number, page: number): string;
  /** `YHM|<req>|H|<pág>|<días>|<tipo>|<búsqueda>` (`feature/hdv/HdvMarketProtocol.java:13-38`). */
  sales(
    reqId: number,
    page: number,
    days: number,
    type: number,
    search: string,
  ): string;
  /** `YHM|<req>|M|<modelo>|<días>|<origen>` (`feature/hdv/HdvMarketProtocol.java:31-34`). */
  market(
    reqId: number,
    templateId: number,
    days: number,
    source: number,
  ): string;
  /** `YIS|<req>|<modelo>` (`object/ItemSetPreview.java:15-58`). */
  itemSet(reqId: number, templateId: number): string;
}

const MAX_REQ_ID = 999_999_999_999;
const MAX_NUMBER_9 = 999_999_999;
const MAX_SEARCH_ENCODED = 64;
const MAX_HISTORY_PAGE = 10_000;
const MAX_SALES_PAGE = 83;

function ranged(value: number, min: number, max: number, what: string): string {
  const text = wireInt(value, what);
  if (value < min || value > max) {
    throw new RangeError(`${what}: fuera de rango ${min}..${max}: ${value}`);
  }
  return text;
}

function lotCode(lot: number): string {
  switch (lot) {
    case 1:
      return "1";
    case 10:
      return "2";
    case 100:
      return "3";
    default:
      throw new RangeError(`lote invalido ${lot} (1, 10 o 100)`);
  }
}

function oneOf(value: number, allowed: readonly number[], what: string) {
  const text = wireInt(value, what);
  if (!allowed.includes(value)) {
    throw new RangeError(`${what}: se esperaba ${allowed.join("|")}: ${value}`);
  }
  return text;
}

function bounded(line: string, max: number, what: string): string {
  if (line.length > max) {
    throw new RangeError(
      `${what}: linea de ${line.length} caracteres (maximo ${max})`,
    );
  }
  return line;
}

export const hdv: HdvOut = Object.freeze({
  open: (mode: "buy" | "sell") => {
    if (mode !== "buy" && mode !== "sell") {
      throw new RangeError(`modo de mercadillo invalido: ${String(mode)}`);
    }
    return mode === "buy" ? "ER11" : "ER10";
  },
  types: (type: number) => `EHT${ranged(type, 0, MAX_NUMBER_9, "EHT.type")}`,
  lines: (templateId: number) =>
    `EHl${ranged(templateId, 0, MAX_NUMBER_9, "EHl.template")}`,
  price: (templateId: number) =>
    `EHP${ranged(templateId, 0, MAX_NUMBER_9, "EHP.template")}`,
  buy: (lineId: number, lot: number, price: number) =>
    `EHB${ranged(lineId, 0, MAX_NUMBER_9, "EHB.lineId")}|${lotCode(lot)}|${ranged(price, 1, 2_000_000_000, "EHB.price")}`,
  search: (type: number, templateId: number) =>
    `EHS${ranged(type, 0, MAX_NUMBER_9, "EHS.type")}|${ranged(templateId, 0, MAX_NUMBER_9, "EHS.template")}`,
  sell: (guid: number, lot: number, price: number) =>
    `EMO+${ranged(guid, 0, MAX_NUMBER_9, "EMO.guid")}|${lotCode(lot)}|${ranged(price, 1, 2_000_000_000, "EMO.price")}`,
  withdraw: (offerId: number, quantity: number) =>
    `EMO-${ranged(offerId, 0, MAX_NUMBER_9, "EMO.offerId")}|${ranged(quantity, 1, MAX_NUMBER_9, "EMO.quantity")}`,
  history: (reqId: number, page: number) =>
    bounded(
      `YHV|${ranged(reqId, 0, MAX_REQ_ID, "YHV.reqId")}|${ranged(page, 0, MAX_HISTORY_PAGE, "YHV.page")}`,
      60,
      "YHV",
    ),
  sales: (
    reqId: number,
    page: number,
    days: number,
    type: number,
    search: string,
  ) => {
    const encoded = encodeURIComponent(search);
    if (encoded.length > MAX_SEARCH_ENCODED) {
      throw new RangeError(
        `YHM.search: ${encoded.length} caracteres codificados (maximo ${MAX_SEARCH_ENCODED})`,
      );
    }
    return bounded(
      `YHM|${ranged(reqId, 0, MAX_REQ_ID, "YHM.reqId")}|H|${ranged(page, 0, MAX_SALES_PAGE, "YHM.page")}|${oneOf(days, [1, 7, 30], "YHM.days")}|${ranged(type, 0, 1000, "YHM.type")}|${encoded}`,
      420,
      "YHM",
    );
  },
  market: (reqId: number, templateId: number, days: number, source: number) =>
    `YHM|${ranged(reqId, 0, MAX_REQ_ID, "YHM.reqId")}|M|${ranged(templateId, 0, MAX_NUMBER_9, "YHM.template")}|${oneOf(days, [1, 7, 30], "YHM.days")}|${oneOf(source, [0, 1, 2], "YHM.source")}`,
  itemSet: (reqId: number, templateId: number) =>
    bounded(
      `YIS|${ranged(reqId, 0, MAX_REQ_ID, "YIS.reqId")}|${ranged(templateId, 0, MAX_NUMBER_9, "YIS.template")}`,
      80,
      "YIS",
    ),
});

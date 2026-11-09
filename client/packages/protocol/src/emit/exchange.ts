import { wireInt } from "./numbers";

/**
 * Emisores del intercambio (jugadores, tiendas de PNJ y banco) (sprint 20 T4, nombres del sprint 22). Fuentes
 * relativas a `02-game/src/`. Los guids van en decimal (el de `ASK`/`OAKO` llega en hex y el
 * protocolo ya lo convierte a número).
 */
export interface ExchangeOut {
  /** `ER<tipo>|<id>` (`game/GameClient.java:3225-3279,5457-5562`); tipo 1 = jugador. */
  request(type: number, playerId: number): string;
  /** `ER15`: inventario de la montura equipada (`game/GameClient.java:5668-5679`). */
  openMountInventory(): string;
  /** `EA` (`game/GameClient.java:3229-3231`). */
  accept(): string;
  /** `EMO+<guid>|<cantidad>` (`game/GameClient.java:3243-3246`). */
  addItem(guid: number, quantity: number): string;
  /** `EMO-<guid>|<cantidad>` (`game/GameClient.java:3243-3246`). */
  removeItem(guid: number, quantity: number): string;
  /** `EB<plantilla>|<cantidad>`: compra a un PNJ (`game/GameClient.java:5413-5817`). */
  buy(templateId: number, quantity: number): string;
  /** `ES<guid>|<cantidad>`: venta a un PNJ (`game/GameClient.java:5413-5817`). */
  sell(guid: number, quantity: number): string;
  /** `EMG<kamas>`; en el banco, negativo = retirar (`game/GameClient.java:4156-4177`). */
  kamas(amount: number): string;
  /** `EK` (`game/GameClient.java:3237-3239`). */
  ready(): string;
  /** `EV` (`game/GameClient.java:3274-3276`). */
  leave(): string;
}

export const exchange: ExchangeOut = Object.freeze({
  openMountInventory: () => "ER15",
  request: (type: number, playerId: number) =>
    `ER${wireInt(type, "ER.type")}|${wireInt(playerId, "ER.id")}`,
  accept: () => "EA",
  addItem: (guid: number, quantity: number) =>
    `EMO+${wireInt(guid, "EMO.guid")}|${wireInt(quantity, "EMO.quantity")}`,
  removeItem: (guid: number, quantity: number) =>
    `EMO-${wireInt(guid, "EMO.guid")}|${wireInt(quantity, "EMO.quantity")}`,
  buy: (templateId: number, quantity: number) =>
    `EB${wireInt(templateId, "EB.templateId")}|${wireInt(quantity, "EB.quantity")}`,
  sell: (guid: number, quantity: number) =>
    `ES${wireInt(guid, "ES.guid")}|${wireInt(quantity, "ES.quantity")}`,
  kamas: (amount: number) => `EMG${wireInt(amount, "EMG.amount")}`,
  ready: () => "EK",
  leave: () => "EV",
});

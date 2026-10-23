import { wireInt } from "./numbers";

/**
 * Emisores del intercambio (jugadores, tiendas de PNJ y banco) (sprint 20 T4, nombres del sprint 22). Fuentes
 * relativas a `02-game/src/`. Los guids van en decimal (el de `ASK`/`OAKO` llega en hex y el
 * protocolo ya lo convierte a número).
 */
export interface ExchangeOut {
  /** `ER<tipo>|<id>` (`game/GameClient.java:3208-3262,5440-5545`); tipo 1 = jugador. */
  request(type: number, playerId: number): string;
  /** `EA` (`game/GameClient.java:3212-3214`). */
  accept(): string;
  /** `EMO+<guid>|<cantidad>` (`game/GameClient.java:3226-3229`). */
  addItem(guid: number, quantity: number): string;
  /** `EMO-<guid>|<cantidad>` (`game/GameClient.java:3226-3229`). */
  removeItem(guid: number, quantity: number): string;
  /** `EB<plantilla>|<cantidad>`: compra a un PNJ (`game/GameClient.java:5396-5800`). */
  buy(templateId: number, quantity: number): string;
  /** `ES<guid>|<cantidad>`: venta a un PNJ (`game/GameClient.java:5396-5800`). */
  sell(guid: number, quantity: number): string;
  /** `EMG<kamas>`; en el banco, negativo = retirar (`game/GameClient.java:4139-4160`). */
  kamas(amount: number): string;
  /** `EK` (`game/GameClient.java:3220-3222`). */
  ready(): string;
  /** `EV` (`game/GameClient.java:3257-3259`). */
  leave(): string;
}

export const exchange: ExchangeOut = Object.freeze({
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

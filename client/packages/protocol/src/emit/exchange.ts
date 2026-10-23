import { wireInt } from "./numbers";

/**
 * Emisores del intercambio entre jugadores (sprint 20 T4, nombres del sprint 22). Fuentes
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
  ready: () => "EK",
  leave: () => "EV",
});

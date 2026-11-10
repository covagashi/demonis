import { wireInt } from "./numbers";

/**
 * Emisores del intercambio (jugadores, tiendas de PNJ y banco) (sprint 20 T4, nombres del sprint 22). Fuentes
 * relativas a `02-game/src/`. Los guids van en decimal (el de `ASK`/`OAKO` llega en hex y el
 * protocolo ya lo convierte a número).
 */
export interface ExchangeOut {
  /** `ER<tipo>|<id>` (`game/GameClient.java:3225-3279,5457-5562`); tipo 1 = jugador. */
  request(type: number, playerId: number): string;
  /**
   * `ER12|<cliente>|<skill>` (el artesano invita) o `ER13|<artesano>|<skill>` (el cliente pide): taller
   * con cliente (sprint 48, H23; `game/GameClient.java:5474-5640`).
   */
  requestCraft(type: 12 | 13, playerId: number, skillId: number): string;
  /**
   * `EP<1|2>O<+|-><guid>|<cant>`: objeto del pago (`1`) o del pago si sale bien (`2`); solo el
   * cliente (`game/GameClient.java:5153-5172`, AS2 `movementPayItem`).
   */
  payItem(bar: 1 | 2, add: boolean, guid: number, quantity: number): string;
  /** `EP<1|2>G<kamas>`: kamas del pago, total (`game/GameClient.java:5153-5172`). */
  payKamas(bar: 1 | 2, kamas: number): string;
  /** `ER15`: inventario de la montura equipada (`game/GameClient.java:5668-5679`). */
  openMountInventory(): string;
  /**
   * `ER6|<personaje>`: la tienda propia del modo mercante (`game/GameClient.java:5832-5838`). El
   * id es obligatorio: `request` lee `packet.substring(2, 4)` y una línea `ER6` revienta (`:5475`).
   */
  openOwnStore(characterId: number): string;
  /** `EMO+<guid>|<cant>|<precio>`: pone a la venta en la tienda propia (`game/GameClient.java:4053-4078`). */
  sellInStore(guid: number, quantity: number, price: number): string;
  /** `EB<guid>|<cant>`: compra a un mercante (`game/GameClient.java:3326-3400`). */
  buyFromMerchant(guid: number, quantity: number): string;
  /** `Eq`: pide la tasa del modo mercante (`game/GameClient.java:5176-5209`). */
  askMerchantMode(): string;
  /** `EQ`: paga la tasa y se queda como mercante (desconecta; `game/GameClient.java:5210-5250`). */
  confirmMerchantMode(): string;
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
  requestCraft: (type: 12 | 13, playerId: number, skillId: number) =>
    `ER${type}|${wireInt(playerId, "ER.id")}|${wireInt(skillId, "ER.skill")}`,
  payItem: (bar: 1 | 2, add: boolean, guid: number, quantity: number) =>
    `EP${bar}O${add ? "+" : "-"}${wireInt(guid, "EP.guid")}|${wireInt(quantity, "EP.quantity")}`,
  payKamas: (bar: 1 | 2, kamas: number) =>
    `EP${bar}G${wireInt(kamas, "EP.kamas")}`,
  openOwnStore: (characterId: number) =>
    `ER6|${wireInt(characterId, "ER6.characterId")}`,
  sellInStore: (guid: number, quantity: number, price: number) =>
    `EMO+${wireInt(guid, "EMO.guid")}|${wireInt(quantity, "EMO.quantity")}|${wireInt(price, "EMO.price")}`,
  buyFromMerchant: (guid: number, quantity: number) =>
    `EB${wireInt(guid, "EB.guid")}|${wireInt(quantity, "EB.quantity")}`,
  askMerchantMode: () => "Eq",
  confirmMerchantMode: () => "EQ",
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

import { wireInt } from "./numbers";

/**
 * Emisores del inventario (sprint 21 T3). Fuentes relativas a `02-game/src/` (1.8.102): el
 * despacho por segunda letra está en `game/GameClient.java:8556-8610` (`parseObjectPacket`).
 * Los guids van en decimal (el de `ASK`/`OAKO` llega en hex y el protocolo ya lo convierte).
 */
export interface ItemOut {
  /**
   * Objetos vivos (sprint 47, H38; `game/GameClient.java:9400-9520`): `Ox<guid>|<pos>` disocia,
   * `Of<guid>|<pos>|<víctima>` alimenta con otro objeto, `Os<guid>|<pos>|<apariencia>` la cambia.
   */
  obviDissociate(guid: number, position: number): string;
  obviFeed(guid: number, position: number, victimGuid: number): string;
  obviSkin(guid: number, position: number, skin: number): string;
  /**
   * `Ol<guid>` (sprint 53, H38): vincula el objeto al personaje o lo desvincula si ya lo está
   * (`game/GameClient.java:816-834`, despacho en `:8578-8579`). El Flash manda `Ol<id>,<0|1>,<días>`
   * (`aks/Items.as:63-66`) solo en servidores Temporis (`ItemViewer.as:437-450`); Demonis lee todo
   * lo que sigue a `Ol` como un guid (`Long.parseLong`), así que se manda el guid solo.
   */
  link(guid: number): string;
  /**
   * `OM<guid>|<posición>[|<cantidad>]`; posición `-1` = mochila. La cantidad solo viaja si se da
   * (`game/GameClient.java:8772-8810`, `movementObject`).
   */
  move(guid: number, position: number, quantity?: number): string;
  /** `Od<guid>|<cantidad>`: destruir (`game/GameClient.java:8672`, `destroyObject`). */
  destroy(guid: number, quantity: number): string;
  /** `OD<guid>|<cantidad>`: tirar al suelo (`game/GameClient.java:8713`, `dropObject`). */
  drop(guid: number, quantity: number): string;
  /**
   * `OU<guid>|<idObjetivo o vacío>|<celda o vacío>|<cantidad>` (`game/GameClient.java:9332`,
   * `useObject`).
   */
  use(
    guid: number,
    targetId: number | undefined,
    cell: number | undefined,
    quantity: number,
  ): string;
  /**
   * `xE<n>|<icono>|<nombre>`: crea el conjunto `n` (0 a 9) o, si existe, solo lo renombra
   * (`game/GameClient.java:1375-1407`).
   */
  quickSetEdit(index: number, icon: number, name: string): string;
  /** `xS<n>`: guarda el equipo actual en un conjunto existente. */
  quickSetSave(index: number): string;
  /** `xL<n>`: equipa el conjunto. */
  quickSetLoad(index: number): string;
  /** `xD<n>`: borra el conjunto. */
  quickSetDelete(index: number): string;
}

export const item: ItemOut = Object.freeze({
  obviDissociate: (guid: number, position: number) =>
    `Ox${wireInt(guid, "Ox.guid")}|${wireInt(position, "Ox.position")}`,
  obviFeed: (guid: number, position: number, victimGuid: number) =>
    `Of${wireInt(guid, "Of.guid")}|${wireInt(position, "Of.position")}|${wireInt(victimGuid, "Of.victim")}`,
  obviSkin: (guid: number, position: number, skin: number) =>
    `Os${wireInt(guid, "Os.guid")}|${wireInt(position, "Os.position")}|${wireInt(skin, "Os.skin")}`,
  link: (guid: number) => `Ol${wireInt(guid, "Ol.guid")}`,
  move: (guid: number, position: number, quantity?: number) =>
    `OM${wireInt(guid, "OM.guid")}|${wireInt(position, "OM.position")}${
      quantity === undefined ? "" : `|${wireInt(quantity, "OM.quantity")}`
    }`,
  destroy: (guid: number, quantity: number) =>
    `Od${wireInt(guid, "Od.guid")}|${wireInt(quantity, "Od.quantity")}`,
  drop: (guid: number, quantity: number) =>
    `OD${wireInt(guid, "OD.guid")}|${wireInt(quantity, "OD.quantity")}`,
  use: (
    guid: number,
    targetId: number | undefined,
    cell: number | undefined,
    quantity: number,
  ) =>
    `OU${wireInt(guid, "OU.guid")}|${
      targetId === undefined ? "" : wireInt(targetId, "OU.target")
    }|${cell === undefined ? "" : wireInt(cell, "OU.cell")}|${wireInt(quantity, "OU.quantity")}`,
  quickSetEdit: (index: number, icon: number, name: string) =>
    `xE${wireInt(index, "xE.index")}|${wireInt(icon, "xE.icon")}|${name}`,
  quickSetSave: (index: number) => `xS${wireInt(index, "xS.index")}`,
  quickSetLoad: (index: number) => `xL${wireInt(index, "xL.index")}`,
  quickSetDelete: (index: number) => `xD${wireInt(index, "xD.index")}`,
});

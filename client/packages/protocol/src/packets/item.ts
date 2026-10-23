import type { FamilyEntry } from "../entry";
import { int, rest, splitExact } from "../fields";
import { type ItemInstance, parseItemString } from "../items/itemString";

/**
 * Familia `item` (sprint 20 T4, nombres del sprint 21): altas, cambios y bajas de objetos del
 * inventario. `Ow` es `inventory.pods` (`packets/hud.ts`). Fuentes relativas a `02-game/src/`.
 *
 * Trampa de guids: `OAKO` y `OCO` llevan el guid en hexadecimal dentro del objeto; `OR`, `OQ` y
 * `OM` lo llevan en decimal.
 */

/** `OAKO<objeto>`: objeto nuevo (o pila nueva) en el inventario. */
export interface ItemAddPacket {
  kind: "item.add";
  item: ItemInstance;
}

/** `OCO<objeto>`: actualiza un objeto existente. */
export interface ItemChangePacket {
  kind: "item.change";
  item: ItemInstance;
}

/** `OR<guid decimal>`: el objeto sale del inventario. */
export interface ItemRemovePacket {
  kind: "item.remove";
  guid: number;
}

/** `OQ<guid decimal>|<cantidad decimal>`: nueva cantidad de la pila. */
export interface ItemQuantityPacket {
  kind: "item.quantity";
  guid: number;
  quantity: number;
}

/** `OM<guid decimal>|<posición decimal o vacía>`; vacía = mochila (`-1`). */
export interface ItemMovePacket {
  kind: "item.move";
  guid: number;
  position: number;
}

export type ItemPacket =
  | ItemAddPacket
  | ItemChangePacket
  | ItemRemovePacket
  | ItemQuantityPacket
  | ItemMovePacket;

// common/SocketManager.java:1511-1515
function parseAdd(line: string): ItemAddPacket {
  return { kind: "item.add", item: parseItemString(rest(line, "OAKO")) };
}

// common/SocketManager.java:238-244
function parseChange(line: string): ItemChangePacket {
  return { kind: "item.change", item: parseItemString(rest(line, "OCO")) };
}

// common/SocketManager.java:1528-1533
function parseRemove(line: string): ItemRemovePacket {
  return { kind: "item.remove", guid: int(rest(line, "OR"), "OR.guid") };
}

// common/SocketManager.java:1504-1509
function parseQuantity(line: string): ItemQuantityPacket {
  const [guid, quantity] = splitExact(rest(line, "OQ"), "|", 2, "OQ");
  return {
    kind: "item.quantity",
    guid: int(guid, "OQ.guid"),
    quantity: int(quantity, "OQ.quantity"),
  };
}

// common/SocketManager.java:1541-1548
function parseMove(line: string): ItemMovePacket {
  const [guid, position] = splitExact(rest(line, "OM"), "|", 2, "OM");
  return {
    kind: "item.move",
    guid: int(guid, "OM.guid"),
    position: position === "" ? -1 : int(position, "OM.position"),
  };
}

/** Entradas de la familia (`OAKO`, `OCO`, `OR`, `OQ`, `OM`). */
export const ITEM_ENTRIES: readonly FamilyEntry<ItemPacket>[] = [
  {
    prefix: "OAKO",
    kind: "item.add",
    source:
      "common/SocketManager.java:1511-1515; object/GameObject.java:902-909",
    parse: parseAdd,
  },
  {
    prefix: "OCO",
    kind: "item.change",
    source: "common/SocketManager.java:238-244",
    parse: parseChange,
  },
  {
    prefix: "OR",
    kind: "item.remove",
    source: "common/SocketManager.java:1528-1533",
    parse: parseRemove,
  },
  {
    prefix: "OQ",
    kind: "item.quantity",
    source: "common/SocketManager.java:1504-1509",
    parse: parseQuantity,
  },
  {
    prefix: "OM",
    kind: "item.move",
    source: "common/SocketManager.java:1541-1548",
    parse: parseMove,
  },
];

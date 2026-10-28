import type { FamilyEntry } from "../entry";
import { fail, int, rest, splitExact } from "../fields";
import { type ItemInstance, parseItemString } from "../items/itemString";

/**
 * Familia `item` (sprint 20 T4, nombres del sprint 21): altas, cambios y bajas de objetos del
 * inventario. `Ow` es `inventory.pods` (`packets/hud.ts`). Fuentes relativas a `02-game/src/`.
 *
 * Trampa de guids: `OAKO` y `OCO` llevan el guid en hexadecimal dentro del objeto; `OR`, `OQ` y
 * `OM` lo llevan en decimal.
 */

/**
 * `OAKO<objeto>`: objeto nuevo (o pila nueva) en el inventario. El Java manda un objeto, pero el
 * AS2 acepta varios: tras `OAK` van bloques separados por `*`, cada uno con su letra de tipo (`O`
 * objetos separados por `;`; `G` se ignora). `items` los trae todos y `item` es el primero.
 */
export interface ItemAddPacket {
  kind: "item.add";
  item: ItemInstance;
  items: ItemInstance[];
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

/** `OAE<c>`: no se pudo equipar. `L` nivel insuficiente; el cliente conoce también `F` y `A`. */
export interface ItemAddErrorPacket {
  kind: "item.addError";
  code: string;
}

/** `OdE`: fallo al destruir un objeto. */
export interface ItemDeleteErrorPacket {
  kind: "item.deleteError";
}

/** `OT` (sin herramienta, `jobId` nulo) u `OT<idOficio>`: herramienta de oficio equipada. */
export interface ItemToolPacket {
  kind: "item.tool";
  jobId: number | null;
}

/**
 * `OS+<pano>|<plantillas;>|<efectos>` (panoplia activa) u `OS-<pano>` (ya no activa).
 * `templateIds` son las piezas equipadas; `effects` el bonus sin interpretar.
 */
export interface ItemSetBonusPacket {
  kind: "item.setBonus";
  setId: number;
  active: boolean;
  templateIds: number[];
  effects: string;
}

/**
 * `xC<n>|<icono>|<nombre>`: conjunto creado, renombrado o guardado; `xC<n>|0|` lo borra (también
 * llega para uno que no existía). Ojo: icono y luego nombre, al revés que `Os`.
 */
export interface ItemQuickSetPacket {
  kind: "item.quickSet";
  index: number;
  icon: number;
  name: string;
  removed: boolean;
}

/** Objeto de un conjunto heredado: guid decimal y posición de equipo. */
export interface QuickSetItemRef {
  guid: number;
  position: number;
}

/** Un bloque de `Os`. */
export interface LegacyQuickSet {
  index: number;
  name: string;
  icon: number;
  items: QuickSetItemRef[];
}

/**
 * `Os<n>|<nombre>|<icono>|<guid>,<pos>;…*` repetido, solo al entrar (el `Os` del cliente para el
 * obvijevan es otro sentido y no pasa por aquí). El servidor añade siempre `0,17` (piedra de alma
 * vacía): se descarta toda entrada con guid 0.
 */
export interface ItemQuickSetsLegacyPacket {
  kind: "item.quickSetsLegacy";
  sets: LegacyQuickSet[];
}

export type ItemPacket =
  | ItemAddPacket
  | ItemChangePacket
  | ItemRemovePacket
  | ItemQuantityPacket
  | ItemMovePacket
  | ItemAddErrorPacket
  | ItemDeleteErrorPacket
  | ItemToolPacket
  | ItemSetBonusPacket
  | ItemQuickSetPacket
  | ItemQuickSetsLegacyPacket;

// common/SocketManager.java:1511-1515; AS2 dofus/aks/DataProcessor.as:578, Items.as:217-259
function parseAdd(line: string): ItemAddPacket {
  const items = rest(line, "OAK")
    .split("*")
    .flatMap((block, index) => {
      const type = block.charAt(0);
      if (type === "G") return [];
      if (type !== "O") fail(`OAK: bloque ${index} de tipo desconocido`);
      return block.slice(1).split(";");
    })
    .filter((chunk) => chunk !== "")
    .map((chunk) => parseItemString(chunk));
  const [item] = items;
  if (item === undefined) fail("OAKO: sin objetos");
  return { kind: "item.add", item, items };
}

// common/SocketManager.java:238-244
function parseChange(line: string): ItemChangePacket {
  return { kind: "item.change", item: parseItemString(rest(line, "OCO")) };
}

// common/SocketManager.java:113-118 (`GAME_SEND_UPDATE_ITEM`: `"OC|" + parseItem()`, mismo
// objeto que el de `OCO`; object/GameObject.java:902-909)
function parseUpdate(line: string): ItemChangePacket {
  return { kind: "item.change", item: parseItemString(rest(line, "OC|")) };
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

// common/SocketManager.java:1569-1573
function parseAddError(line: string): ItemAddErrorPacket {
  return { kind: "item.addError", code: rest(line, "OAE") };
}

// common/SocketManager.java:1535-1539
function parseDeleteError(line: string): ItemDeleteErrorPacket {
  if (line !== "OdE") fail("OdE: texto de mas");
  return { kind: "item.deleteError" };
}

// common/SocketManager.java:311-317
function parseTool(line: string): ItemToolPacket {
  const id = rest(line, "OT");
  return { kind: "item.tool", jobId: id === "" ? null : int(id, "OT.jobId") };
}

// common/SocketManager.java:2005-2066
function parseSetBonusOn(line: string): ItemSetBonusPacket {
  const [setId, templates, effects] = splitExact(
    rest(line, "OS+"),
    "|",
    3,
    "OS+",
  );
  return {
    kind: "item.setBonus",
    setId: int(setId, "OS.setId"),
    active: true,
    templateIds:
      templates === ""
        ? []
        : templates.split(";").map((t, i) => int(t, `OS.templates[${i}]`)),
    effects,
  };
}

function parseSetBonusOff(line: string): ItemSetBonusPacket {
  return {
    kind: "item.setBonus",
    setId: int(rest(line, "OS-"), "OS.setId"),
    active: false,
    templateIds: [],
    effects: "",
  };
}

function quickSetIndex(text: string | undefined, what: string): number {
  const index = int(text, what);
  if (index < 0 || index > 9) fail(`${what}: fuera de 0..9: ${index}`);
  return index;
}

// common/SocketManager.java:205-208; game/GameClient.java:1362-1394
function parseQuickSet(line: string): ItemQuickSetPacket {
  const [index, icon, ...name] = rest(line, "xC").split("|");
  if (name.length === 0) fail("xC: faltan campos");
  const iconValue = int(icon, "xC.icon");
  if (iconValue < 0 || iconValue > 30) {
    fail(`xC.icon: fuera de 0..30: ${iconValue}`);
  }
  return {
    kind: "item.quickSet",
    index: quickSetIndex(index, "xC.index"),
    icon: iconValue,
    name: name.join("|"),
    removed: iconValue === 0,
  };
}

// common/SocketManager.java:209-212; client/Player.java:6156-6174
function parseQuickSetsLegacy(line: string): ItemQuickSetsLegacyPacket {
  const sets = rest(line, "Os")
    .split("*")
    .filter((block) => block !== "")
    .map((block, b): LegacyQuickSet => {
      const [index, name, icon, items] = splitExact(block, "|", 4, `Os[${b}]`);
      return {
        index: quickSetIndex(index, `Os[${b}].index`),
        name,
        icon: int(icon, `Os[${b}].icon`),
        items: items
          .split(";")
          .filter((chunk) => chunk !== "")
          .map((chunk, i) => {
            const [guid, position] = splitExact(
              chunk,
              ",",
              2,
              `Os[${b}].items[${i}]`,
            );
            return {
              guid: int(guid, `Os[${b}].items[${i}].guid`),
              position: int(position, `Os[${b}].items[${i}].position`),
            };
          })
          .filter((ref) => ref.guid !== 0),
      };
    });
  return { kind: "item.quickSetsLegacy", sets };
}

/** Entradas de la familia (`OAKO`, `OCO`, `OC|`, `OR`, `OQ`, `OM`, `OAE`, `OdE`, `OT`, `OS+`, `OS-`, `xC`, `Os`). */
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
    prefix: "OC|",
    kind: "item.change",
    source: "common/SocketManager.java:113-118; object/GameObject.java:902-909",
    parse: parseUpdate,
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
  {
    prefix: "OAE",
    kind: "item.addError",
    source: "common/SocketManager.java:1569-1573",
    parse: parseAddError,
  },
  {
    prefix: "OdE",
    kind: "item.deleteError",
    source: "common/SocketManager.java:1535-1539",
    parse: parseDeleteError,
  },
  {
    prefix: "OT",
    kind: "item.tool",
    source: "common/SocketManager.java:311-317",
    parse: parseTool,
  },
  {
    prefix: "OS+",
    kind: "item.setBonus",
    source: "common/SocketManager.java:2005-2066",
    parse: parseSetBonusOn,
  },
  {
    prefix: "OS-",
    kind: "item.setBonus",
    source: "common/SocketManager.java:2005-2066",
    parse: parseSetBonusOff,
  },
  {
    prefix: "xC",
    kind: "item.quickSet",
    source: "common/SocketManager.java:205-208; game/GameClient.java:1362-1394",
    parse: parseQuickSet,
  },
  {
    prefix: "Os",
    kind: "item.quickSetsLegacy",
    source: "common/SocketManager.java:209-212; client/Player.java:6156-6174",
    parse: parseQuickSetsLegacy,
  },
];

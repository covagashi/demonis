import type { FamilyEntry } from "../entry";
import {
  at,
  color,
  fail,
  flag,
  hex,
  int,
  nonEmpty,
  rest,
  splitAtLeast,
  splitExact,
} from "../fields";

/**
 * Familia `char`: lista, creación, borrado y selección de personaje en el game.
 * Fuentes relativas a `02-game/src/`. Formatos exactos: sprints/sprint-02-protocolo-base.md, T5.
 */

/**
 * Objeto tal como viaja en `ASK` (`object/GameObject.java:867-874`, `GameObject.parseItem`):
 * `<guidHex>~<plantillaHex>~<cantidadHex>~<posiciónHex o vacío>~<efectos>~<rareza decimal>;`.
 * La lista son objetos concatenados, cada uno terminado en `;`.
 */
export interface ItemWire {
  guid: number;
  templateId: number;
  quantity: number;
  /** Posición vacía (no equipado) = `-1`. */
  position: number;
  /** Efectos sin interpretar (los interpreta el sprint 21). */
  effects: string;
  /** Extensión Demonis (6.º campo); si falta, `null`. */
  rarity: number | null;
}

/** Colores 1-3: hex sin `#` convertido a número, o `-1` (sin color). */
export type CharacterColors = [number, number, number];

/**
 * Accesorios de `ALK` en orden arma, sombrero, capa, mascota, escudo. Cada trozo vacío, hex,
 * o `hex~16~look` / `hex~17~look` (obvijevan); se guardan como texto (sprint 13).
 */
export type CharacterAccessories = [string, string, string, string, string];

/**
 * Entrada de `ALK`: `<id>;<nombre>;<nivel>;<gfx>;<c1hex>;<c2hex>;<c3hex>;<accesorios>;<mercader>;<serverId>;<muerto>[;<muertes>]`
 * (`client/Player.java:2336-2366`). Con 11 campos `deathCount = null`; con 12 (modo heroico,
 * `1;0`) `deathCount = Number(campo[11])`.
 */
export interface CharacterListEntry {
  id: number;
  name: string;
  level: number;
  gfx: number;
  colors: CharacterColors;
  accessories: CharacterAccessories;
  merchant: boolean;
  serverId: number;
  dead: boolean;
  deathCount: number | null;
}

/**
 * `ALK<msAbono>|<n>` + (`|<entrada>`)* (`common/SocketManager.java:151-163`).
 * Si `count` no coincide con el número de entradas, malformed.
 */
export interface CharListPacket {
  kind: "char.list";
  subscriptionMs: number;
  count: number;
  characters: CharacterListEntry[];
}

/** `AAK` (`common/SocketManager.java:175-178`). */
export interface CharCreatedPacket {
  kind: "char.created";
}

/**
 * `AAE<c>`: `a` nombre en uso o inválido, `f` 5 personajes, `F` fallo, `n` nombre vacío al
 * renombrar (`common/SocketManager.java:165-189,2988-2991`; `client/Player.java:7822,7826`).
 */
export interface CharCreateErrorPacket {
  kind: "char.createError";
  code: string;
}

/** `ADE` (`common/SocketManager.java:180-183`). */
export interface CharDeleteErrorPacket {
  kind: "char.deleteError";
}

/**
 * `ASK|<id>|<nombre>|<nivel>|<clase o -1>|<sexo>|<gfx>|<c1hex>|<c2hex>|<c3hex>|<objetos>`
 * (`common/SocketManager.java:257-279`; `client/Player.java:3294-3303`).
 */
export interface CharSelectedPacket {
  kind: "char.selected";
  id: number;
  name: string;
  level: number;
  /** `-1` en modo encarnación (`getMorphMode`). */
  classId: number;
  sex: number;
  gfx: number;
  colors: CharacterColors;
  items: ItemWire[];
}

/** `ASE` (`common/SocketManager.java:191-195`). */
export interface CharSelectErrorPacket {
  kind: "char.selectError";
}

/** `GCK|<tipo>|<nombre>`, respuesta a `GC1` (`common/SocketManager.java:326-330`). */
export interface CharGameCreatedPacket {
  kind: "char.gameCreated";
  mode: number;
  name: string;
}

/**
 * `AC<clase>`: cambio de clase pagado en el panel (sprint 52, H51; `common/SocketManager.java:2935-2938`,
 * `client/PlayerLook.kt:165`). El Flash no lo atiende (no hay `case "C"` bajo `A` en
 * `DataProcessor.as:164-306`): lo que cambia lo traen los `SL`, `As` y `GM` que siguen.
 */
export interface CharClassChangedPacket {
  kind: "char.classChanged";
  classId: number;
}

export type CharPacket =
  | CharClassChangedPacket
  | CharListPacket
  | CharCreatedPacket
  | CharCreateErrorPacket
  | CharDeleteErrorPacket
  | CharSelectedPacket
  | CharSelectErrorPacket
  | CharGameCreatedPacket;

// object/GameObject.java:867-874 (parseItem): <guidHex>~<plantillaHex>~<cantidadHex>~<posHex|vacio>~<efectos>~<rareza>;
function parseItems(text: string, what: string): ItemWire[] {
  if (text === "") return [];
  if (!text.endsWith(";")) fail(`${what}: la lista de objetos no acaba en ;`);
  return text
    .slice(0, -1)
    .split(";")
    .map((item, index): ItemWire => {
      const w = `${what}[${index}]`;
      const parts = item.split("~");
      if (parts.length !== 5 && parts.length !== 6) {
        fail(`${w}: se esperaban 5 o 6 campos, llegaron ${parts.length}`);
      }
      const position = at(parts, 3, w);
      return {
        guid: hex(parts[0], `${w}.guid`),
        templateId: hex(parts[1], `${w}.templateId`),
        quantity: hex(parts[2], `${w}.quantity`),
        position: position === "" ? -1 : hex(position, `${w}.position`),
        effects: at(parts, 4, w),
        rarity: parts.length === 6 ? int(parts[5], `${w}.rarity`) : null,
      };
    });
}

// client/Player.java:2336-2366 (parseALK)
function parseListEntry(entry: string, index: number): CharacterListEntry {
  const what = `ALK[${index}]`;
  const f = entry.split(";");
  if (f.length !== 11 && f.length !== 12) {
    fail(`${what}: se esperaban 11 o 12 campos, llegaron ${f.length}`);
  }
  const accessories = at(f, 7, what).split(",");
  if (accessories.length !== 5) {
    fail(
      `${what}.accessories: se esperaban 5 trozos, llegaron ${accessories.length}`,
    );
  }
  return {
    id: int(f[0], `${what}.id`),
    name: nonEmpty(f[1], `${what}.name`),
    level: int(f[2], `${what}.level`),
    gfx: int(f[3], `${what}.gfx`),
    colors: [
      color(f[4], `${what}.color1`),
      color(f[5], `${what}.color2`),
      color(f[6], `${what}.color3`),
    ],
    accessories: accessories as CharacterAccessories,
    merchant: flag(f[8], `${what}.merchant`),
    serverId: int(f[9], `${what}.serverId`),
    dead: f[10] === "1",
    deathCount: f.length === 12 ? int(f[11], `${what}.deathCount`) : null,
  };
}

// common/SocketManager.java:151-163; client/Player.java:2336-2366
function parseList(line: string): CharListPacket {
  const [subscription, count, ...entries] = rest(line, "ALK").split("|");
  const n = int(count, "ALK.count");
  if (n !== entries.length) {
    fail(`ALK: count ${n} no coincide con ${entries.length} entradas`);
  }
  return {
    kind: "char.list",
    subscriptionMs: int(subscription, "ALK.subscriptionMs"),
    count: n,
    characters: entries.map(parseListEntry),
  };
}

// common/SocketManager.java:175-178
function parseCreated(): CharCreatedPacket {
  return { kind: "char.created" };
}

// common/SocketManager.java:165-189,2988-2991; client/Player.java:7822,7826
function parseCreateError(line: string): CharCreateErrorPacket {
  return {
    kind: "char.createError",
    code: nonEmpty(rest(line, "AAE").charAt(0), "AAE.code"),
  };
}

// common/SocketManager.java:180-183
function parseDeleteError(): CharDeleteErrorPacket {
  return { kind: "char.deleteError" };
}

// common/SocketManager.java:257-279; client/Player.java:3294-3303
function parseSelected(line: string): CharSelectedPacket {
  const parts = splitAtLeast(line, "|", 11, "ASK");
  if (parts[0] !== "ASK") fail("ASK: prefijo inesperado");
  return {
    kind: "char.selected",
    id: int(parts[1], "ASK.id"),
    name: nonEmpty(parts[2], "ASK.name"),
    level: int(parts[3], "ASK.level"),
    classId: int(parts[4], "ASK.classId"),
    sex: int(parts[5], "ASK.sex"),
    gfx: int(parts[6], "ASK.gfx"),
    colors: [
      color(parts[7], "ASK.color1"),
      color(parts[8], "ASK.color2"),
      color(parts[9], "ASK.color3"),
    ],
    items: parseItems(parts.slice(10).join("|"), "ASK.items"),
  };
}

// common/SocketManager.java:191-195
function parseSelectError(): CharSelectErrorPacket {
  return { kind: "char.selectError" };
}

// common/SocketManager.java:326-330
function parseGameCreated(line: string): CharGameCreatedPacket {
  const [, mode, name] = splitExact(line, "|", 3, "GCK");
  return {
    kind: "char.gameCreated",
    mode: int(mode, "GCK.mode"),
    name: nonEmpty(name, "GCK.name"),
  };
}

/** Entradas de la familia (`ALK`, `AAK`, `AAE`, `ADE`, `ASK`, `ASE`, `GCK`). */
// common/SocketManager.java:2935-2938
function parseClassChanged(line: string): CharClassChangedPacket {
  return {
    kind: "char.classChanged",
    classId: int(rest(line, "AC"), "AC.classId"),
  };
}

export const CHAR_ENTRIES: readonly FamilyEntry<CharPacket>[] = [
  {
    prefix: "AC",
    kind: "char.classChanged",
    source: "common/SocketManager.java:2935-2938; client/PlayerLook.kt:165",
    parse: parseClassChanged,
  },
  {
    prefix: "ALK",
    kind: "char.list",
    source: "common/SocketManager.java:151-163; client/Player.java:2336-2366",
    parse: parseList,
  },
  {
    prefix: "AAK",
    kind: "char.created",
    source: "common/SocketManager.java:175-178",
    parse: parseCreated,
  },
  {
    prefix: "AAE",
    kind: "char.createError",
    source:
      "common/SocketManager.java:165-189,2988-2991; client/Player.java:7822,7826",
    parse: parseCreateError,
  },
  {
    prefix: "ADE",
    kind: "char.deleteError",
    source: "common/SocketManager.java:180-183",
    parse: parseDeleteError,
  },
  {
    prefix: "ASK",
    kind: "char.selected",
    source:
      "common/SocketManager.java:257-279; client/Player.java:3294-3303; object/GameObject.java:867-874",
    parse: parseSelected,
  },
  {
    prefix: "ASE",
    kind: "char.selectError",
    source: "common/SocketManager.java:191-195",
    parse: parseSelectError,
  },
  {
    prefix: "GCK",
    kind: "char.gameCreated",
    source: "common/SocketManager.java:326-330",
    parse: parseGameCreated,
  },
];

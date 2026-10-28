import type { ParseContext } from "../context";
import type { FamilyEntry } from "../entry";
import { fail, hex, int, rest, splitExact } from "../fields";

/**
 * Familia `actor` (sprint 13, contrato de T1; parsers de T2). Fuentes relativas a `02-game/src/`.
 * Formatos exactos y casos: `sprints/sprint-13-actores.md` («Envoltura de `GM`», «Jugador fuera de
 * pelea», «Otros tipos», «Formatos de pelea»). Lectura del cliente Flash:
 * `dofus/aks/extend/GameIn.as:11-606, 1346-1387`.
 *
 * Reglas comunes a todos los tipos (T2 las implementa tal cual):
 *
 * - `GM` = `GM|<e1>|<e2>|...`; cada entrada empieza por `+` (alta), `~` (re-creación) o `-`
 *   (baja). Las entradas vacías y las que empiezan por otro carácter se ignoran (no son error).
 *   `entries` va **en el orden recibido**; quien la consume la recorre de la última a la primera
 *   (`GameIn.as:95`). `GM` sin `|` (o `GM|` solo) da `entries: []`.
 * - Una entrada `+`/`~` con menos de 7 campos (`;`) es error de formato (`malformed` del paquete
 *   entero). Una baja `-<id>` con id no entero, también.
 * - Campos comunes: `0` celda (`-1` = celda del personaje local; se guarda `-1` y la resuelve
 *   game-core), `1` dirección 0..7, `2` bonus (estrellas del grupo; 0 en el resto), `3` id,
 *   `4` nombre (o id de plantilla en PNJ y monstruos), `5` tipo (`<n>[,<título>]`), `6` gfx.
 * - Los campos que faltan al final de la entrada se leen como vacíos (`""`), nunca como error,
 *   salvo los marcados «obligatorio» en cada tipo.
 * - Colores (`Hex`): hexadecimal sin `#` → número; `-1`, vacío o no hexadecimal → `null`.
 * - Números `int` decimales; los ids de plantilla de accesorio en hexadecimal.
 */

/** Color `0xRRGGBB`, o `null` = conservar el color del clip (`-1`, vacío o no hexadecimal). */
export type Hex = number | null;

/** Tres colores por zona (`color1..color3`). */
export type ColorsWire = readonly [Hex, Hex, Hex];

/** Un elemento del campo gfx: `<gfxId>[^<escala>]`; escala `N` (X = Y = N %) o `NxM`; sin `^`, 100. */
export interface GfxEntry {
  gfxId: number;
  /** En %, 100 = tamaño normal. Un sufijo no numérico que no sea `NxM` da 100. */
  scaleX: number;
  scaleY: number;
}

/**
 * Campo 6 ya partido (`GameIn.as:132-167, 1346-1387`): primero se quita un `*` final
 * (`noFlip = true`) y un `*` inicial (`allowGhost = false`); después, con `,` la forma es
 * `circle`, con `:` es `line` y si no `none`. El primer elemento es el actor; los demás son
 * seguidores en orden (los elementos vacíos se descartan: el Flash tampoco los dibuja).
 */
export interface GfxField {
  main: GfxEntry;
  followers: readonly GfxEntry[];
  shape: "none" | "circle" | "line";
  noFlip: boolean;
  allowGhost: boolean;
}

/**
 * Accesorio de un hueco. `templateId` es el id de plantilla (hexadecimal en el paquete). Obvijevan
 * (`<idHex>~<16|17>~<look>`): `type` = 16 o 17 y `frame = max(0, look - 1)`; si no, los dos `null`.
 * Una posición vacía o `0` no crea `AccessoryWire` (el hueco es `null`). No se reproduce el
 * arrastre de tipo y frame del AS2 entre posiciones (decisión de T1, `docs/decisions.md`).
 */
export interface AccessoryWire {
  templateId: number;
  type: number | null;
  frame: number | null;
}

/**
 * Siempre 5 huecos, índice = hueco: `0` arma, `1` sombrero, `2` capa, `3` mascota, `4` escudo
 * (`Player.java:2716-2797`; `CharactersManager.as:526-568`). Listas de 4 (monstruos) dejan el
 * hueco 4 en `null`; las posiciones a partir de la sexta se ignoran.
 */
export type AccessoriesWire = readonly [
  AccessoryWire | null,
  AccessoryWire | null,
  AccessoryWire | null,
  AccessoryWire | null,
  AccessoryWire | null,
];

/**
 * `<índice>,<valor>,<grado>,<nivel+id>[,<caído>]` (`Player.java:2636-2645`, `GameIn.as:525-528`).
 * `levelPlusId` es `null` si falta el cuarto subcampo; en el doble de pelea (tipo 10) el servidor
 * manda ahí el id, no nivel + id (`Fighter.java:1793-1797`). `fallen` = quinto subcampo `=== "1"`.
 */
export interface AlignmentWire {
  index: number;
  value: number;
  grade: number;
  levelPlusId: number | null;
  fallen: boolean;
}

/**
 * Emblema de gremio `fondo,colorFondo,motivo,colorMotivo` en base 36. `null` en el campo que lo
 * contiene si no son cuatro enteros en base 36 (no es error de formato).
 */
export interface GuildEmblemWire {
  background: number;
  backgroundColor: number;
  symbol: number;
  symbolColor: number;
}

export interface GuildWire {
  name: string;
  emblem: GuildEmblemWire | null;
}

/**
 * Montura del jinete: `<modelo>` o `<modelo>,<c1hex>,<c2hex>,<c3hex>` (`Mount.java:472-479`,
 * `Player.java:6983-6994`). `customColors` solo existe con colores (camaleón); cada color vacío o
 * `-1` es `null` (= el color del propio jugador, lo resuelve game-core). Campo vacío = sin montura.
 */
export interface MountWire {
  modelId: number;
  customColors: ColorsWire | null;
}

interface ActorWireBase {
  /** Campo 0; `-1` = celda del personaje local (la resuelve el reducer). */
  cell: number;
  /** Campo 1, 0..7. */
  dir: number;
  /** Campo 3. */
  id: number;
  /** La entrada sin el `+`/`~` inicial, tal cual. */
  raw: string;
}

/** Jugador fuera de pelea (cualquier tipo que no sea negativo; `Player.java:2618-2688`). */
export interface PlayerActorWire extends ActorWireBase {
  type: "player";
  name: string;
  /** Campo 5 antes de `,`. */
  classId: number;
  /** Título de Frigost tras `,` en el campo 5 (`<id>[*<param>]`); `null` si no hay. */
  titleId: number | null;
  titleParam: string | null;
  gfx: GfxField;
  /** Campo 7. */
  sex: number;
  /** Campo 8. */
  alignment: AlignmentWire;
  /** Campos 9-11. */
  colors: ColorsWire;
  /** Campo 12. */
  accessories: AccessoriesWire;
  /** Campo 13: 0, 1 (nivel 100-199), 2 (200 o más), 3 (objetos especiales). Vacío = 0. */
  aura: number;
  /** Campos 14 y 15 (vacíos en Demonis). */
  emote: string;
  emoteTimer: string;
  /** Campos 16 y 17; `null` si el nombre viene vacío (gremio de menos de 10 miembros). */
  guild: GuildWire | null;
  /**
   * Campo 18. El AS2 lo llama `restrictions`, pero Demonis manda ahí `Player.getSpeed()` (0, o -40
   * en fantasma) con `-1` delante si el jugador está muerto y no es fantasma (`-10` = muerto con
   * velocidad 0). Con `dead` y prefijo `-1`, se quita el prefijo (resto vacío = 0). No son bits de
   * restricción: los sprints 16 y 23 no deben leerlo como tales.
   */
  speed: number;
  /** Campo 19. */
  mount: MountWire | null;
  /** Campo 20 (`isDead()`, extra de Demonis) `=== "1"`. El AS2 lee ahí otra cosa. */
  dead: boolean;
}

/** PNJ `-4` (`Npc.java:43-79`; `GameIn.as:278-294`). */
export interface NpcActorWire extends ActorWireBase {
  type: "npc";
  /** Campo 4 (id de plantilla, `N.d[t]` del lang `npc`). Obligatorio. */
  templateId: number;
  gfx: GfxField;
  sex: number;
  /** Campos 8-10. */
  colors: ColorsWire;
  /** Campo 11. */
  accessories: AccessoriesWire;
  /** Campo 12: `4` = misión disponible; `-1` (o no numérico) = nada. */
  extraClip: number;
  /** Campo 13; `null` si no es numérico. */
  customArtwork: number | null;
}

/** Miembro de un grupo de monstruos, en el orden del paquete (el primero es el líder). */
export interface MonsterGroupMemberWire {
  /** Del campo 4 (`a,b,..`). */
  templateId: number;
  /** Del campo 6 (`gfx^size,gfx^size,..`), mismo índice; falta = error de formato. */
  gfx: GfxEntry;
  /** Del campo 7 (`n1,n2,..`), mismo índice; falta = error de formato. */
  level: number;
  /** Campo `8 + 2i` (`c1,c2,c3`); si falta, los tres `null`. */
  colors: ColorsWire;
  /** Campo `9 + 2i`; si falta, los cinco `null`. */
  accessories: AccessoriesWire;
}

/** Grupo de monstruos `-3` (`Monster.java:1183-1233`; `GameIn.as:217-277`). */
export interface MonsterGroupActorWire extends ActorWireBase {
  type: "monsterGroup";
  /** Campo 2: bonus de estrellas en %. */
  bonus: number;
  /** Al menos uno. */
  members: readonly MonsterGroupMemberWire[];
  /** `*` final del campo 6. */
  noFlip: boolean;
}

/** Monstruo `-2` o criatura `-1` fuera de pelea (Demonis no los envía; `GameIn.as:175-216`). */
export interface MonsterActorWire extends ActorWireBase {
  type: "monster" | "creature";
  /** Campo 4. */
  templateId: number;
  gfx: GfxField;
  /** Campo 7 (`powerLevel`, grado). */
  grade: number;
  colors: ColorsWire;
  accessories: AccessoriesWire;
}

/** Mercante `-5` (`Player.java:2690-2714`; `GameIn.as:295-312`). */
export interface MerchantActorWire extends ActorWireBase {
  type: "merchant";
  name: string;
  gfx: GfxField;
  /** Campos 7-9. */
  colors: ColorsWire;
  /** Campo 10. */
  accessories: AccessoriesWire;
  /** Campos 11 y 12; `null` si el nombre viene vacío. */
  guild: GuildWire | null;
  /** Campo 13. */
  offlineType: number;
}

/** Recaudador `-6` fuera de pelea (`Collector.java:73-107`; `GameIn.as:313-338`). */
export interface CollectorActorWire extends ActorWireBase {
  type: "collector";
  /** Campo 4 = `N1,N2` en base 36: nombre y apellido del lang `names` (`NF.f[N1]`, `NF.n[N2]`). */
  nameIds: readonly [number, number];
  gfx: GfxField;
  /** Campo 7. */
  guildLevel: number;
  /** Campos 8 y 9. */
  guild: GuildWire;
}

/** Montura de cercado `-9` (`Mount.java:1140-1153`; `GameIn.as:380-392`). */
export interface ParkMountActorWire extends ActorWireBase {
  type: "parkMount";
  /** Campo 4; puede venir vacío (el Flash muestra `NO_NAME`). */
  name: string;
  /** `7009`, `7005` o `7002` con su escala. */
  gfx: GfxField;
  /** Campo 7 (`Sans Maitre` sin dueño). */
  ownerName: string;
  /** Campo 8. */
  level: number;
  /** Campo 9: modelo (`RI[modelo]` del lang `rides`). */
  modelId: number;
}

/** Prisma `-10` (`Prism.java:258-267`; `GameIn.as:393-404`). */
export interface PrismActorWire extends ActorWireBase {
  type: "prism";
  name: string;
  gfx: GfxField;
  /** Campo 7. */
  level: number;
  /** Campo 8. */
  grade: number;
  /** Campo 9: índice de alineación. */
  alignment: number;
}

/** Mutante `-7`/`-8`: solo se guarda lo común y `raw` (`GameIn.as:339-379`). */
export interface MutantActorWire extends ActorWireBase {
  type: "mutant";
  variant: -7 | -8;
  name: string;
  gfx: GfxField;
}

/** Jugador o doble en pelea (`Fighter.java:1714-1752, 1788-1820`; `GameIn.as:413-470`). */
export interface FighterPlayerActorWire extends ActorWireBase {
  type: "fighterPlayer";
  name: string;
  classId: number;
  gfx: GfxField;
  sex: number;
  /** Campo 8. */
  level: number;
  /** Campo 9. */
  alignment: AlignmentWire;
  /** Campos 10-12. */
  colors: ColorsWire;
  /** Campo 13. */
  accessories: AccessoriesWire;
  /** Campos 14-16. */
  lp: number;
  ap: number;
  mp: number;
  /** Campos 17-23: resistencias neutra, tierra, fuego, agua y aire, esquiva PA y esquiva PM. */
  resistances: readonly number[];
  /** Campo 24 (fijo). */
  team: number;
  /** Campo 25 (mismo formato que el 19 fuera de pelea). */
  mount: MountWire | null;
  /** Campo 28 en el AS2; Demonis no lo envía: `null`. */
  lpMax: number | null;
}

/**
 * Monstruo en pelea `-2` (también el prisma en pelea, gfx 8100/8101; `Fighter.java:1754-1786`).
 * Regla del AS2 (`GameIn.as:192-206`): con más de 18 campos, resistencias en 15-21 y `team` en 22;
 * si no, `team` en 15 y `resistances` vacía.
 */
export interface FighterMonsterActorWire extends ActorWireBase {
  type: "fighterMonster";
  templateId: number;
  gfx: GfxField;
  grade: number;
  colors: ColorsWire;
  accessories: AccessoriesWire;
  /** Campo 12 (Demonis manda los PV máximos). */
  lp: number;
  ap: number;
  mp: number;
  resistances: readonly number[];
  team: number;
  /** Campo 23 (o 16); Demonis no lo envía: `null`. */
  lpMax: number | null;
}

/** Recaudador en pelea `-6` (`Fighter.java:1771-1781`; `GameIn.as:320-332`). */
export interface FighterCollectorActorWire extends ActorWireBase {
  type: "fighterCollector";
  nameIds: readonly [number, number];
  gfx: GfxField;
  /** Campo 7: nivel del gremio. */
  level: number;
  lp: number;
  ap: number;
  mp: number;
  /** Campos 11-17. */
  resistances: readonly number[];
  /** Campo 18. */
  team: number;
}

/** Unión por `type` (C3, ampliación del sprint 13). */
export type ActorWire =
  | PlayerActorWire
  | NpcActorWire
  | MonsterGroupActorWire
  | MonsterActorWire
  | MerchantActorWire
  | CollectorActorWire
  | ParkMountActorWire
  | PrismActorWire
  | MutantActorWire
  | FighterPlayerActorWire
  | FighterMonsterActorWire
  | FighterCollectorActorWire;

export type ActorType = ActorWire["type"];

/** Entrada de `GM`. `alter` = `~` (re-creación: quitar y volver a crear). */
export type GmEntry =
  | { op: "add" | "alter"; actor: ActorWire }
  | { op: "remove"; id: number };

/** `GM|...` (`SocketManager.java:386-395, 430`). */
export interface ActorListPacket {
  kind: "actor.list";
  /** En el orden recibido; el reducer las aplica de la última a la primera. */
  entries: GmEntry[];
}

/** `eD<id>|<dir>` (`SocketManager.java:1419-1424`). */
export interface ActorDirectionPacket {
  kind: "actor.direction";
  id: number;
  dir: number;
}

/**
 * `Oa<id>|<accesorios>`: accesorios nuevos de un actor tras equipar (`Player.parseToOa`,
 * `client/Player.java:2636-2639`). Mismo formato que el campo de accesorios del `GM` (cinco huecos
 * `arma,sombrero,capa,mascota,escudo`, `getGMStuffString`, `client/Player.java:2716-2797`).
 */
export interface ActorAccessoriesPacket {
  kind: "actor.accessories";
  id: number;
  accessories: AccessoriesWire;
}

/**
 * `eUK<id>|<gesto>`: gesto de un actor en el mapa (`SocketManager.java:777-782`; los PNJ móviles
 * también, `entity/npc/NpcMovable.java:34`). `emote` es el número de gesto; `0` lo termina.
 */
export interface ActorEmotePacket {
  kind: "actor.emote";
  id: number;
  emote: number;
}

export type ActorPacket =
  | ActorListPacket
  | ActorDirectionPacket
  | ActorAccessoriesPacket
  | ActorEmotePacket;

// ---------------------------------------------------------------------------------------------
// Ayudas de parseo (privadas). Un campo ausente se lee como "".
// ---------------------------------------------------------------------------------------------

/** Campo `i` de la entrada; ausente = vacío. */
function field(fields: readonly string[], i: number): string {
  return fields[i] ?? "";
}

/** Entero decimal obligatorio (vacío o ausente = error). */
function reqInt(fields: readonly string[], i: number, what: string): number {
  return int(fields[i], `${what}[${i}]`);
}

/** Entero decimal opcional: vacío o ausente = 0; texto no numérico = error. */
function optIntText(text: string | undefined, what: string): number {
  return text === undefined || text === "" ? 0 : int(text, what);
}

function optInt(fields: readonly string[], i: number, what: string): number {
  return optIntText(fields[i], `${what}[${i}]`);
}

/** Entero decimal o `null` si el campo viene vacío; texto no numérico = error. */
function nullableInt(
  fields: readonly string[],
  i: number,
  what: string,
): number | null {
  const text = field(fields, i);
  return text === "" ? null : int(text, `${what}[${i}]`);
}

/** Color hexadecimal sin `#`; `-1`, vacío o no hexadecimal = `null`. */
function parseHexColor(text: string | undefined): Hex {
  if (text === undefined || !/^[0-9a-fA-F]+$/.test(text)) return null;
  const n = Number.parseInt(text, 16);
  return Number.isSafeInteger(n) ? n : null;
}

/** Tres colores en campos consecutivos (`i`, `i + 1`, `i + 2`). */
function colorsAt(fields: readonly string[], i: number): ColorsWire {
  return [
    parseHexColor(fields[i]),
    parseHexColor(fields[i + 1]),
    parseHexColor(fields[i + 2]),
  ];
}

/** Tres colores en un solo campo `c1,c2,c3` (miembros de grupo). */
function colorsInList(text: string): ColorsWire {
  const parts = text.split(",");
  return [
    parseHexColor(parts[0]),
    parseHexColor(parts[1]),
    parseHexColor(parts[2]),
  ];
}

/** `<gfxId>[^<escala>]`; escala `N` o `NxM`; cualquier otro sufijo da 100. */
function parseGfxEntry(text: string, what: string): GfxEntry {
  const caret = text.indexOf("^");
  const idText = caret < 0 ? text : text.slice(0, caret);
  const gfxId = int(idText, what);
  const scale = caret < 0 ? "" : text.slice(caret + 1);
  const xy = /^(-?\d+)x(-?\d+)$/.exec(scale);
  if (xy !== null) {
    return { gfxId, scaleX: Number(xy[1]), scaleY: Number(xy[2]) };
  }
  if (/^-?\d+$/.test(scale)) {
    const n = Number(scale);
    return { gfxId, scaleX: n, scaleY: n };
  }
  return { gfxId, scaleX: 100, scaleY: 100 };
}

// dofus/aks/extend/GameIn.as:132-167, 1346-1387 (orden de los `*`, forma por `,` o `:`)
function parseGfxField(text: string, what: string): GfxField {
  let body = text;
  let noFlip = false;
  let allowGhost = true;
  if (body.endsWith("*")) {
    body = body.slice(0, -1);
    noFlip = true;
  }
  if (body.startsWith("*")) {
    body = body.slice(1);
    allowGhost = false;
  }
  let shape: GfxField["shape"] = "none";
  let elements = [body];
  if (body.includes(",")) {
    shape = "circle";
    elements = body.split(",");
  } else if (body.includes(":")) {
    shape = "line";
    elements = body.split(":");
  }
  const main = parseGfxEntry(elements[0] ?? "", `${what}.main`);
  const followers: GfxEntry[] = [];
  for (const element of elements.slice(1)) {
    // Los seguidores vacíos o ilegibles se descartan: el Flash tampoco los dibuja.
    if (!/^-?\d+(\^.*)?$/.test(element)) continue;
    followers.push(parseGfxEntry(element, `${what}.follower`));
  }
  return { main, followers, shape, noFlip, allowGhost };
}

// client/Player.java:2716-2797 (`getGMStuffString`), CharactersManager.as:526-568
function parseAccessory(text: string, what: string): AccessoryWire | null {
  if (text === "" || text === "0") return null;
  if (text.includes("~")) {
    const [idText, typeText, lookText] = text.split("~");
    return {
      templateId: hex(idText, `${what}.id`),
      type: int(typeText, `${what}.type`),
      frame: Math.max(0, int(lookText, `${what}.look`) - 1),
    };
  }
  return { templateId: hex(text, what), type: null, frame: null };
}

/** Cinco huecos `arma,sombrero,capa,mascota,escudo`; las posiciones sobrantes se ignoran. */
function parseAccessories(text: string, what: string): AccessoriesWire {
  const parts = text.split(",");
  const slot = (i: number) => parseAccessory(parts[i] ?? "", `${what}[${i}]`);
  return [slot(0), slot(1), slot(2), slot(3), slot(4)];
}

// client/Player.java:2636-2645, fight/Fighter.java:1719-1726
function parseAlignment(text: string, what: string): AlignmentWire {
  const parts = text.split(",");
  const level = parts[3];
  return {
    index: optIntText(parts[0], `${what}.index`),
    value: optIntText(parts[1], `${what}.value`),
    grade: optIntText(parts[2], `${what}.grade`),
    levelPlusId:
      level === undefined || level === "" ? null : int(level, `${what}.level`),
    fallen: parts[4] === "1",
  };
}

/** `fondo,colorFondo,motivo,colorMotivo` en base 36, o `null` si no son cuatro enteros. */
export function parseEmblem(text: string): GuildEmblemWire | null {
  const parts = text.split(",");
  if (parts.length !== 4 || !parts.every((p) => /^[0-9a-zA-Z]+$/.test(p))) {
    return null;
  }
  const [background, backgroundColor, symbol, symbolColor] = parts.map((p) =>
    Number.parseInt(p, 36),
  );
  if (
    background === undefined ||
    backgroundColor === undefined ||
    symbol === undefined ||
    symbolColor === undefined
  ) {
    return null;
  }
  return { background, backgroundColor, symbol, symbolColor };
}

/** Gremio `null` si el nombre viene vacío (gremio de menos de 10 miembros). */
function parseGuild(name: string, emblem: string): GuildWire | null {
  return name === "" ? null : { name, emblem: parseEmblem(emblem) };
}

// entity/mount/Mount.java:472-479, client/Player.java:6983-6994
function parseMount(text: string, what: string): MountWire | null {
  if (text === "") return null;
  const parts = text.split(",");
  const modelId = int(parts[0], `${what}.model`);
  if (parts.length === 1) return { modelId, customColors: null };
  return {
    modelId,
    customColors: [
      parseHexColor(parts[1]),
      parseHexColor(parts[2]),
      parseHexColor(parts[3]),
    ],
  };
}

/** `N1,N2` en base 36 (nombre y apellido del recaudador); lo ilegible vale 0. */
function parseNameIds(text: string): readonly [number, number] {
  const parts = text.split(",");
  const id36 = (p: string | undefined): number =>
    p !== undefined && /^[0-9a-zA-Z]+$/.test(p) ? Number.parseInt(p, 36) : 0;
  return [id36(parts[0]), id36(parts[1])];
}

/** Resistencias y esquivas: `count` enteros desde el campo `from`. */
function numbersAt(
  fields: readonly string[],
  from: number,
  count: number,
  what: string,
): number[] {
  const out: number[] = [];
  for (let i = from; i < from + count; i++) out.push(optInt(fields, i, what));
  return out;
}

/** Campo 5: `<tipo>[,<título>]` con título `<id>[*<param>]` (GameIn.as:139-147). */
function parseTypeField(text: string | undefined): {
  code: number;
  titleId: number | null;
  titleParam: string | null;
} {
  const t = text ?? "";
  const comma = t.indexOf(",");
  const code = int(comma < 0 ? t : t.slice(0, comma), "GM.type[5]");
  if (comma < 0) return { code, titleId: null, titleParam: null };
  const title = t.slice(comma + 1);
  if (title === "") return { code, titleId: null, titleParam: null };
  const star = title.indexOf("*");
  return {
    code,
    titleId: int(star < 0 ? title : title.slice(0, star), "GM.title[5]"),
    titleParam: star < 0 ? null : title.slice(star + 1),
  };
}

/** Entero decimal del icono o artwork del PNJ; lo no numérico es `null`. */
function lenientInt(text: string): number | null {
  return /^-?\d+$/.test(text) ? Number(text) : null;
}

type ActorBase = { cell: number; dir: number; id: number; raw: string };

// client/Player.java:2618-2688
function parsePlayer(
  f: readonly string[],
  base: ActorBase,
  classId: number,
  titleId: number | null,
  titleParam: string | null,
): ActorWire {
  const dead = field(f, 20) === "1";
  let speedText = field(f, 18);
  // El servidor antepone "-1" a la velocidad si el jugador está muerto y no es fantasma.
  if (dead && speedText.startsWith("-1")) speedText = speedText.slice(2);
  return {
    ...base,
    type: "player",
    name: field(f, 4),
    classId,
    titleId,
    titleParam,
    gfx: parseGfxField(field(f, 6), "GM.gfx[6]"),
    sex: optInt(f, 7, "GM.sex"),
    alignment: parseAlignment(field(f, 8), "GM.alignment[8]"),
    colors: colorsAt(f, 9),
    accessories: parseAccessories(field(f, 12), "GM.accessories[12]"),
    aura: optInt(f, 13, "GM.aura"),
    emote: field(f, 14),
    emoteTimer: field(f, 15),
    guild: parseGuild(field(f, 16), field(f, 17)),
    speed: optIntText(speedText, "GM.speed[18]"),
    mount: parseMount(field(f, 19), "GM.mount[19]"),
    dead,
  };
}

// entity/npc/Npc.java:43-79
function parseNpc(f: readonly string[], base: ActorBase): ActorWire {
  return {
    ...base,
    type: "npc",
    templateId: reqInt(f, 4, "GM.template"),
    gfx: parseGfxField(field(f, 6), "GM.gfx[6]"),
    sex: optInt(f, 7, "GM.sex"),
    colors: colorsAt(f, 8),
    accessories: parseAccessories(field(f, 11), "GM.accessories[11]"),
    extraClip: lenientInt(field(f, 12)) ?? -1,
    customArtwork: lenientInt(field(f, 13)),
  };
}

// entity/monster/Monster.java:1183-1233
function parseMonsterGroup(f: readonly string[], base: ActorBase): ActorWire {
  const templateIds = field(f, 4)
    .split(",")
    .map((t) => int(t, "GM.group.template[4]"));
  let gfxText = field(f, 6);
  const noFlip = gfxText.endsWith("*");
  if (noFlip) gfxText = gfxText.slice(0, -1);
  const gfxList = gfxText.split(",");
  const levels = field(f, 7).split(",");
  const members: MonsterGroupMemberWire[] = templateIds.map(
    (templateId, i) => ({
      templateId,
      gfx: parseGfxEntry(gfxList[i] ?? "", `GM.group.gfx[6][${i}]`),
      level: int(levels[i], `GM.group.level[7][${i}]`),
      colors: colorsInList(field(f, 8 + 2 * i)),
      accessories: parseAccessories(
        field(f, 9 + 2 * i),
        `GM.group.accessories[${9 + 2 * i}]`,
      ),
    }),
  );
  return {
    ...base,
    type: "monsterGroup",
    bonus: optInt(f, 2, "GM.bonus"),
    members,
    noFlip,
  };
}

// GameIn.as:175-216 (Demonis no envía criaturas ni monstruos sueltos fuera de pelea)
function parseMonster(
  f: readonly string[],
  base: ActorBase,
  type: "monster" | "creature",
): ActorWire {
  return {
    ...base,
    type,
    templateId: reqInt(f, 4, "GM.template"),
    gfx: parseGfxField(field(f, 6), "GM.gfx[6]"),
    grade: optInt(f, 7, "GM.grade"),
    colors: colorsAt(f, 8),
    accessories: parseAccessories(field(f, 11), "GM.accessories[11]"),
  };
}

// client/Player.java:2690-2714
function parseMerchant(f: readonly string[], base: ActorBase): ActorWire {
  return {
    ...base,
    type: "merchant",
    name: field(f, 4),
    gfx: parseGfxField(field(f, 6), "GM.gfx[6]"),
    colors: colorsAt(f, 7),
    accessories: parseAccessories(field(f, 10), "GM.accessories[10]"),
    guild: parseGuild(field(f, 11), field(f, 12)),
    offlineType: optInt(f, 13, "GM.offlineType"),
  };
}

// entity/Collector.java:73-107
function parseCollector(f: readonly string[], base: ActorBase): ActorWire {
  return {
    ...base,
    type: "collector",
    nameIds: parseNameIds(field(f, 4)),
    gfx: parseGfxField(field(f, 6), "GM.gfx[6]"),
    guildLevel: optInt(f, 7, "GM.guildLevel"),
    guild: { name: field(f, 8), emblem: parseEmblem(field(f, 9)) },
  };
}

// entity/mount/Mount.java:1140-1153
function parseParkMount(f: readonly string[], base: ActorBase): ActorWire {
  return {
    ...base,
    type: "parkMount",
    name: field(f, 4),
    gfx: parseGfxField(field(f, 6), "GM.gfx[6]"),
    ownerName: field(f, 7),
    level: optInt(f, 8, "GM.level"),
    modelId: optInt(f, 9, "GM.model"),
  };
}

// entity/Prism.java:259-267
function parsePrism(f: readonly string[], base: ActorBase): ActorWire {
  return {
    ...base,
    type: "prism",
    name: field(f, 4),
    gfx: parseGfxField(field(f, 6), "GM.gfx[6]"),
    level: optInt(f, 7, "GM.level"),
    grade: optInt(f, 8, "GM.grade"),
    alignment: optInt(f, 9, "GM.alignment"),
  };
}

// fight/Fighter.java:1714-1752 (tipo 1) y 1788-1820 (tipo 10, el doble)
function parseFighterPlayer(
  f: readonly string[],
  base: ActorBase,
  classId: number,
): ActorWire {
  return {
    ...base,
    type: "fighterPlayer",
    name: field(f, 4),
    classId,
    gfx: parseGfxField(field(f, 6), "GM.gfx[6]"),
    sex: optInt(f, 7, "GM.sex"),
    level: optInt(f, 8, "GM.level"),
    alignment: parseAlignment(field(f, 9), "GM.alignment[9]"),
    colors: colorsAt(f, 10),
    accessories: parseAccessories(field(f, 13), "GM.accessories[13]"),
    lp: reqInt(f, 14, "GM.lp"),
    ap: reqInt(f, 15, "GM.ap"),
    mp: reqInt(f, 16, "GM.mp"),
    resistances: numbersAt(f, 17, 7, "GM.resistance"),
    team: reqInt(f, 24, "GM.team"),
    mount: parseMount(field(f, 25), "GM.mount[25]"),
    lpMax: null,
  };
}

// fight/Fighter.java:1754-1786 (tipos 2 y 7), GameIn.as:192-206
function parseFighterMonster(f: readonly string[], base: ActorBase): ActorWire {
  const long = f.length > 18;
  return {
    ...base,
    type: "fighterMonster",
    templateId: reqInt(f, 4, "GM.template"),
    gfx: parseGfxField(field(f, 6), "GM.gfx[6]"),
    grade: optInt(f, 7, "GM.grade"),
    colors: colorsAt(f, 8),
    accessories: parseAccessories(field(f, 11), "GM.accessories[11]"),
    lp: reqInt(f, 12, "GM.lp"),
    ap: reqInt(f, 13, "GM.ap"),
    mp: reqInt(f, 14, "GM.mp"),
    resistances: long ? numbersAt(f, 15, 7, "GM.resistance") : [],
    team: reqInt(f, long ? 22 : 15, "GM.team"),
    lpMax: monsterLpMax(f, long ? 23 : 16),
  };
}

/**
 * Vida máxima opcional tras el equipo. Demonis pone ahí además marcas de texto: la bomba del
 * Roublard llega con `;DM1857=PASSIVE_BOMB` (`feature/modernclass/combat/RoublardBombManager.java:126-127`),
 * que el Flash copia sin validar a `LPmax` (`dofus/aks/extend/GameIn.as:199`). Una marca `DM…` es
 * `null`; cualquier otro texto no numérico sigue siendo un error.
 */
function monsterLpMax(f: readonly string[], i: number): number | null {
  if (/^DM\d+=/.test(field(f, i))) return null;
  return nullableInt(f, i, "GM.lpMax");
}

// fight/Fighter.java:1771-1781 (tipo 5)
function parseFighterCollector(
  f: readonly string[],
  base: ActorBase,
): ActorWire {
  return {
    ...base,
    type: "fighterCollector",
    nameIds: parseNameIds(field(f, 4)),
    gfx: parseGfxField(field(f, 6), "GM.gfx[6]"),
    level: optInt(f, 7, "GM.level"),
    lp: reqInt(f, 8, "GM.lp"),
    ap: reqInt(f, 9, "GM.ap"),
    mp: reqInt(f, 10, "GM.mp"),
    resistances: numbersAt(f, 11, 7, "GM.resistance"),
    team: reqInt(f, 18, "GM.team"),
  };
}

/**
 * Una entrada `+`/`~` sin el carácter de operación (todavía sin partir por `;`) a `ActorWire`.
 * Con `ctx.fighting` usa los formatos de pelea para jugador, monstruo y recaudador (el resto de
 * tipos no cambia). Lanza `PacketFormatError` si no cumple el formato.
 */
// client/Player.java:2618 (jugador), entity/npc/Npc.java:43, entity/monster/Monster.java:1183,
// fight/Fighter.java:1705 (pelea)
export function parseActorWire(raw: string, ctx: ParseContext): ActorWire {
  const f = raw.split(";");
  if (f.length < 7) fail(`GM: la entrada tiene ${f.length} campos, minimo 7`);
  const base: ActorBase = {
    cell: reqInt(f, 0, "GM.cell"),
    dir: reqInt(f, 1, "GM.dir"),
    id: reqInt(f, 3, "GM.id"),
    raw,
  };
  const { code, titleId, titleParam } = parseTypeField(f[5]);
  switch (code) {
    case -1:
      return parseMonster(f, base, "creature");
    case -2:
      return ctx.fighting
        ? parseFighterMonster(f, base)
        : parseMonster(f, base, "monster");
    case -3:
      return parseMonsterGroup(f, base);
    case -4:
      return parseNpc(f, base);
    case -5:
      return parseMerchant(f, base);
    case -6:
      return ctx.fighting
        ? parseFighterCollector(f, base)
        : parseCollector(f, base);
    case -7:
    case -8:
      return {
        ...base,
        type: "mutant",
        variant: code,
        name: field(f, 4),
        gfx: parseGfxField(field(f, 6), "GM.gfx[6]"),
      };
    case -9:
      return parseParkMount(f, base);
    case -10:
      return parsePrism(f, base);
    default:
      return ctx.fighting
        ? parseFighterPlayer(f, base, code)
        : parsePlayer(f, base, code, titleId, titleParam);
  }
}

// common/SocketManager.java:386-395, 430
/** `GM|+<alta>|~<re-creación>|-<id>...`; las entradas vacías o de otro tipo se ignoran. */
export function parseActorList(
  line: string,
  ctx: ParseContext,
): ActorListPacket {
  const body = rest(line, "GM");
  const entries: GmEntry[] = [];
  if (body === "") return { kind: "actor.list", entries };
  if (!body.startsWith("|")) fail("GM: se esperaba '|' tras el prefijo");
  for (const part of body.slice(1).split("|")) {
    const op = part.charAt(0);
    if (op === "+" || op === "~") {
      entries.push({
        op: op === "+" ? "add" : "alter",
        actor: parseActorWire(part.slice(1), ctx),
      });
    } else if (op === "-") {
      entries.push({ op: "remove", id: int(part.slice(1), "GM.remove") });
    }
  }
  return { kind: "actor.list", entries };
}

// common/SocketManager.java:1419
/** `eD<id>|<dir>`. */
export function parseActorDirection(
  line: string,
  _ctx: ParseContext,
): ActorDirectionPacket {
  const [id, dir] = splitExact(rest(line, "eD"), "|", 2, "eD");
  return {
    kind: "actor.direction",
    id: int(id, "eD.id"),
    dir: int(dir, "eD.dir"),
  };
}

/**
 * Entradas del registro. T2 implementa los parsers de arriba y no toca esta lista (prefijos,
 * kinds y fuentes quedan fijados aquí).
 */
// client/Player.java:2636-2639 (`parseToOa`), client/Player.java:2716-2797
export function parseActorAccessories(
  line: string,
  _ctx: ParseContext,
): ActorAccessoriesPacket {
  const [id, accessories] = splitExact(rest(line, "Oa"), "|", 2, "Oa");
  return {
    kind: "actor.accessories",
    id: int(id, "Oa.id"),
    accessories: parseAccessories(accessories, "Oa.accessories"),
  };
}

// common/SocketManager.java:777-782; entity/npc/NpcMovable.java:34
export function parseActorEmote(
  line: string,
  _ctx: ParseContext,
): ActorEmotePacket {
  const [id, emote] = splitExact(rest(line, "eUK"), "|", 2, "eUK");
  return {
    kind: "actor.emote",
    id: int(id, "eUK.id"),
    emote: int(emote, "eUK.emote"),
  };
}

export const ACTOR_ENTRIES: readonly FamilyEntry<ActorPacket>[] = [
  {
    prefix: "GM",
    kind: "actor.list",
    source:
      "common/SocketManager.java:386-395; common/SocketManager.java:430; client/Player.java:2618-2714; entity/npc/Npc.java:43-79; entity/monster/Monster.java:1183-1233; fight/Fighter.java:1705-1830",
    parse: parseActorList,
  },
  {
    prefix: "eD",
    kind: "actor.direction",
    source: "common/SocketManager.java:1419-1424",
    parse: parseActorDirection,
  },
  {
    prefix: "Oa",
    kind: "actor.accessories",
    source: "client/Player.java:2636-2639; client/Player.java:2716-2797",
    parse: parseActorAccessories,
  },
  {
    prefix: "eUK",
    kind: "actor.emote",
    source: "common/SocketManager.java:777-782; entity/npc/NpcMovable.java:34",
    parse: parseActorEmote,
  },
];

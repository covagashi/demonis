import type { FamilyEntry } from "../entry";
import { fail, flag, int, nonEmpty, rest, splitAtLeast } from "../fields";
import { type GuildEmblemWire, parseEmblem } from "./actor";

/**
 * Familia `house` (sprint 24 T5): casas, cofres y teclado de código (`h*` y `K*`). Fuentes
 * relativas a `02-game/src/` (1.8.102). Los números de línea de `GameClient.java` son los del
 * Java real; los del sprint (`8422-8460`) estaban desplazados.
 *
 * `GAME_SEND_hOUSE` antepone `h` y `GAME_SEND_KODE` antepone `K` (`common/SocketManager.java:2326-2336`),
 * así que `KCK0|8` es `KODE("CK0|8")` y `KKE` es `KODE("KE")`.
 */

/** Gremio de una casa en `hP`: nombre y emblema (`null` si no son cuatro enteros en base 36). */
export interface HouseGuildWire {
  name: string;
  emblem: GuildEmblemWire | null;
}

/** `hP<id>|<pseudoDueño>;<0|1 en venta>[;<gremio>;<emblema>]`; sin dueño, `hP<id>|;0`. */
export interface HousePropertiesPacket {
  kind: "house.properties";
  houseId: number;
  ownerPseudo: string | null;
  forSale: boolean;
  guild: HouseGuildWire | null;
}

/** `hL+|<id>;<acceso>;<0|1 en venta>;<precio>`: casa propia (se envía tras su `hP`). */
export interface HouseOwnedPacket {
  kind: "house.owned";
  houseId: number;
  access: number;
  forSale: boolean;
  price: number;
}

/** `hCK<id>|<precio>`: abre el diálogo de compra o venta. */
export interface HouseSaleDialogPacket {
  kind: "house.saleDialog";
  houseId: number;
  price: number;
}

/** `hSK<id>|<precio>`: la casa queda en venta por `price`. */
export interface HouseSaleSetPacket {
  kind: "house.saleSet";
  houseId: number;
  price: number;
}

/** `hV`: cierra el diálogo de compra o venta. */
export interface HouseClosePacket {
  kind: "house.close";
}

/**
 * `hG<id>` (casa sin gremio) o `hG<id>;<gremio>;<emblema>;<derechos>` (derechos en decimal).
 */
export interface HouseGuildPacket {
  kind: "house.guild";
  houseId: number;
  guild: (HouseGuildWire & { rights: number }) | null;
}

/**
 * Teclado de código: `KCK0|8` (pedir el código para entrar), `KCK1|8` (pedir un código nuevo),
 * `KKE` (código erróneo) y `KV` (cerrar el teclado).
 */
export type HouseCodePacket =
  | { kind: "house.code"; mode: "enter" | "set"; digits: number }
  | { kind: "house.code"; wrong: true }
  | { kind: "house.code"; close: true };

export type HousePacket =
  | HousePropertiesPacket
  | HouseOwnedPacket
  | HouseSaleDialogPacket
  | HouseSaleSetPacket
  | HouseClosePacket
  | HouseGuildPacket
  | HouseCodePacket;

// game/world/HouseManager.java:35-79
function parseProperties(line: string): HousePropertiesPacket {
  const body = rest(line, "hP");
  const bar = body.indexOf("|");
  if (bar < 0) return fail("hP: falta |");
  const houseId = int(body.slice(0, bar), "hP.id");
  const [owner, sale, ...extra] = splitAtLeast(
    body.slice(bar + 1),
    ";",
    2,
    "hP",
  );
  if (extra.length !== 0 && extra.length !== 2) {
    return fail("hP: se esperaban 2 o 4 campos");
  }
  const [guildName, emblem] = extra;
  return {
    kind: "house.properties",
    houseId,
    ownerPseudo: owner === "" ? null : owner,
    forSale: flag(sale, "hP.sale"),
    guild:
      guildName === undefined || guildName === ""
        ? null
        : { name: guildName, emblem: parseEmblem(emblem ?? "") },
  };
}

// game/world/HouseManager.java:80-90
function parseOwned(line: string): HouseOwnedPacket {
  const body = rest(line, "hL+|");
  const parts = body.split(";");
  if (parts.length !== 4) return fail("hL+: se esperaban 4 campos");
  const [id, access, sale, price] = parts;
  return {
    kind: "house.owned",
    houseId: int(id, "hL.id"),
    access: int(access, "hL.access"),
    forSale: flag(sale, "hL.sale"),
    price: int(price, "hL.price"),
  };
}

function parseIdPrice(
  line: string,
  prefix: string,
): { houseId: number; price: number } {
  const body = rest(line, prefix);
  const parts = body.split("|");
  if (parts.length !== 2) return fail(`${prefix}: se esperaban 2 campos`);
  return {
    houseId: int(parts[0], `${prefix}.id`),
    price: int(parts[1], `${prefix}.price`),
  };
}

// area/map/entity/House.java:164-173
function parseSaleDialog(line: string): HouseSaleDialogPacket {
  return { kind: "house.saleDialog", ...parseIdPrice(line, "hCK") };
}

// game/world/HouseManager.java:167
function parseSaleSet(line: string): HouseSaleSetPacket {
  return { kind: "house.saleSet", ...parseIdPrice(line, "hSK") };
}

// game/world/HouseManager.java:166, 182
function parseClose(line: string): HouseClosePacket {
  if (line !== "hV") return fail("hV: sobra texto");
  return { kind: "house.close" };
}

// game/world/HouseManager.java:272-276
function parseGuild(line: string): HouseGuildPacket {
  const parts = rest(line, "hG").split(";");
  const houseId = int(parts[0], "hG.id");
  if (parts.length === 1) return { kind: "house.guild", houseId, guild: null };
  if (parts.length !== 4) return fail("hG: se esperaban 1 o 4 campos");
  return {
    kind: "house.guild",
    houseId,
    guild: {
      name: nonEmpty(parts[1], "hG.name"),
      emblem: parseEmblem(parts[2] ?? ""),
      rights: int(parts[3], "hG.rights"),
    },
  };
}

// area/map/entity/House.java:154, 183; area/map/entity/Trunk.java:173, 190
function parseCodeOpen(line: string): HouseCodePacket {
  const [mode, digits] = rest(line, "KCK").split("|");
  if (mode !== "0" && mode !== "1") return fail("KCK: modo desconocido");
  const n = int(digits, "KCK.digits");
  if (n < 1) return fail("KCK: cifras no positivas");
  return {
    kind: "house.code",
    mode: mode === "0" ? "enter" : "set",
    digits: n,
  };
}

// area/map/entity/House.java:66; area/map/entity/Trunk.java:75
function parseCodeWrong(line: string): HouseCodePacket {
  if (line !== "KKE") return fail("KKE: sobra texto");
  return { kind: "house.code", wrong: true };
}

// game/world/HouseManager.java:176-179; area/map/entity/House.java:67; area/map/entity/Trunk.java:38
function parseCodeClose(line: string): HouseCodePacket {
  if (line !== "KV") return fail("KV: sobra texto");
  return { kind: "house.code", close: true };
}

export const HOUSE_ENTRIES: readonly FamilyEntry<HousePacket>[] = [
  {
    prefix: "hP",
    kind: "house.properties",
    source: "game/world/HouseManager.java:35-79",
    parse: parseProperties,
  },
  {
    prefix: "hL+|",
    kind: "house.owned",
    source: "game/world/HouseManager.java:80-90",
    parse: parseOwned,
  },
  {
    prefix: "hCK",
    kind: "house.saleDialog",
    source: "area/map/entity/House.java:160-173",
    parse: parseSaleDialog,
  },
  {
    prefix: "hSK",
    kind: "house.saleSet",
    source: "game/world/HouseManager.java:158-175",
    parse: parseSaleSet,
  },
  {
    prefix: "hV",
    kind: "house.close",
    source: "game/world/HouseManager.java:166, 181-183",
    parse: parseClose,
  },
  {
    prefix: "hG",
    kind: "house.guild",
    source: "game/world/HouseManager.java:245-276",
    parse: parseGuild,
  },
  {
    prefix: "KCK",
    kind: "house.code",
    source:
      "area/map/entity/House.java:154, 183; area/map/entity/Trunk.java:173, 190",
    parse: parseCodeOpen,
  },
  {
    prefix: "KKE",
    kind: "house.code",
    source: "area/map/entity/House.java:66; area/map/entity/Trunk.java:75",
    parse: parseCodeWrong,
  },
  {
    prefix: "KV",
    kind: "house.code",
    source:
      "game/world/HouseManager.java:176-179; area/map/entity/House.java:67; area/map/entity/Trunk.java:38",
    parse: parseCodeClose,
  },
];

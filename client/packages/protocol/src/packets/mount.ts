import type { FamilyEntry } from "../entry";
import { fail, hex, int, nonEmpty, rest, splitExact } from "../fields";
import { type GuildEmblemWire, parseEmblem } from "./actor";

/**
 * Familia `mount` (sprint 24 T4): monturas (`Re`, `Rd`, `Rr`, `Rx`, `Rn`), cercado (`Rp`, `RD`,
 * `Rv`) y los movimientos del establo y del cercado (`Ee`, `Ef`). Fuentes relativas a `02-game/src/`
 * (1.8.102). La lista de `ECK16` se parsea en `exchange.ts` con `parseMountList`.
 */

export interface MountEffect {
  /** Id del efecto (hexadecimal en el cable). */
  effect: number;
  /** Valor (hexadecimal en el cable). */
  value: number;
  extra: readonly [number, number];
}

export interface MountGauge {
  cur: number;
  max: number;
}

/** Montura serializada por `Mount.parse` (`entity/mount/Mount.java:1136-1138`). */
export interface Mount {
  /** Negativo en las monturas reales (`-6476`). */
  id: number;
  /** Id de raza en `RI` del lang. */
  color: number;
  /** Catorce ancestros; `?` si no hay. */
  ancestors: readonly string[];
  /** Ids de `RIA`; el `0` de «sin capacidades» se quita. */
  capacities: readonly number[];
  name: string;
  sex: number;
  xp: { cur: number; min: number; max: number };
  level: number;
  mountable: boolean;
  podsMax: number;
  wild: boolean;
  stamina: MountGauge;
  maturity: MountGauge;
  energy: MountGauge;
  serenity: { cur: number; min: number; max: number };
  love: MountGauge;
  /** Horas desde la fecundación; `-1` si no está fecundada. */
  fecundHours: number;
  /** `true` si el servidor manda `10` (puede criar). */
  fecund: boolean;
  effects: readonly MountEffect[];
  tiredness: MountGauge;
  /** `max` 20; `cur` es `-1` si está castrada. */
  reproductions: MountGauge;
}

function gauge(text: string | undefined, what: string): MountGauge {
  const [cur, max] = splitExact(text ?? "", ",", 2, what);
  return { cur: int(cur, `${what}.cur`), max: int(max, `${what}.max`) };
}

function flag01(text: string | undefined, what: string): boolean {
  const n = int(text, what);
  if (n !== 0 && n !== 1) return fail(`${what}: se esperaba 0 o 1`);
  return n === 1;
}

function parseEffects(text: string): MountEffect[] {
  if (text === "") return [];
  return text.split(",").map((item) => {
    const [effect, value, a, b] = splitExact(item, "#", 4, "mount.effect");
    return {
      effect: hex(effect, "mount.effect.id"),
      value: hex(value, "mount.effect.value"),
      extra: [int(a, "mount.effect.a"), int(b, "mount.effect.b")] as const,
    };
  });
}

/**
 * Cadena de montura, 21 campos separados por `:` y un `:` final (`entity/mount/Mount.java:1136-1138`).
 * Lanza `PacketFormatError` si falta un campo o un número no lo es; `parseServer` lo convierte en
 * `malformed`.
 */
export function parseMount(text: string): Mount {
  const parts = text.split(":");
  if (parts.length !== 22 || parts[21] !== "") {
    return fail("mount: se esperaban 21 campos y un ':' final");
  }
  const f = (i: number): string => parts[i] ?? "";
  const capacitiesText = f(3);
  if (!capacitiesText.startsWith(",,")) {
    return fail("mount.capacities: falta el prefijo ,,");
  }
  const xp = splitExact(f(6), ",", 3, "mount.xp");
  const serenity = splitExact(f(14), ",", 3, "mount.serenity");
  return {
    id: int(f(0), "mount.id"),
    color: int(f(1), "mount.color"),
    ancestors: f(2).split(","),
    capacities: capacitiesText
      .slice(2)
      .split(",")
      .map((c) => int(c, "mount.capacity"))
      .filter((c) => c !== 0),
    name: f(4),
    sex: int(f(5), "mount.sex"),
    xp: {
      cur: int(xp[0], "mount.xp.cur"),
      min: int(xp[1], "mount.xp.min"),
      max: int(xp[2], "mount.xp.max"),
    },
    level: int(f(7), "mount.level"),
    mountable: flag01(f(8), "mount.mountable"),
    podsMax: int(f(9), "mount.pods"),
    wild: flag01(f(10), "mount.wild"),
    stamina: gauge(f(11), "mount.stamina"),
    maturity: gauge(f(12), "mount.maturity"),
    energy: gauge(f(13), "mount.energy"),
    serenity: {
      cur: int(serenity[0], "mount.serenity.cur"),
      min: int(serenity[1], "mount.serenity.min"),
      max: int(serenity[2], "mount.serenity.max"),
    },
    love: gauge(f(15), "mount.love"),
    fecundHours: int(f(16), "mount.fecundHours"),
    fecund: int(f(17), "mount.fecund") !== 0,
    effects: parseEffects(f(18)),
    tiredness: gauge(f(19), "mount.tiredness"),
    reproductions: gauge(f(20), "mount.reproductions"),
  };
}

/** Lista de cadenas separadas por `;` (`Player.java:4825-4862`); vacío = ninguna. */
export function parseMountList(text: string): Mount[] {
  return text === "" ? [] : text.split(";").map(parseMount);
}

/** `Re+<montura>`, `Re-` (ninguna) o `ReEr` (error). */
export interface MountEquippedPacket {
  kind: "mount.equipped";
  mount: Mount | null;
  error: boolean;
}

/** `Rd<montura>`: respuesta a `Rd<id>|<tiempo>` y a `Rp<id>`. */
export interface MountDescriptionPacket {
  kind: "mount.description";
  mount: Mount;
}

/** `Rr+` montado, `Rr-` desmontado. */
export interface MountRidePacket {
  kind: "mount.ride";
  riding: boolean;
}

/** `Rx<porcentaje>`: XP donada a la montura. */
export interface MountXpPacket {
  kind: "mount.xp";
  percent: number;
}

/** `Rn<nombre>`. */
export interface MountNamePacket {
  kind: "mount.name";
  name: string;
}

/** `Rp<mapa>|<dueño>;<precio>;<tamaño>;<objetosMax>;<gremio>;<emblema>;0`. */
export interface MountParkPacket {
  kind: "mount.park";
  mapId: number;
  /** Id del dueño; `0` en venta, `-1` público. */
  owner: number;
  price: number;
  size: number;
  maxObjects: number;
  guild: { name: string; emblem: GuildEmblemWire | null } | null;
}

/** `RD<mapa>|<precio>|0`: abre la compra o venta de un cercado. */
export interface MountParkSalePacket {
  kind: "mount.parkSale";
  mapId: number;
  price: number;
}

/** `Rv`: cierra la compra o venta. */
export interface MountParkClosePacket {
  kind: "mount.parkClose";
}

/** `Ee+<montura>` entra, `Ee-<id>` sale, `Ee~<montura>` bebé (reenvío de una montura del establo). */
export type StableMovePacket =
  | { kind: "exchange.stableMove"; op: "add" | "baby"; mount: Mount }
  | { kind: "exchange.stableMove"; op: "remove"; id: number };

/** `Ef+<montura>` entra al cercado, `Ef-<id>` sale. */
export type ParkMovePacket =
  | { kind: "exchange.parkMove"; op: "add"; mount: Mount }
  | { kind: "exchange.parkMove"; op: "remove"; id: number };

export type MountPacket =
  | MountEquippedPacket
  | MountDescriptionPacket
  | MountRidePacket
  | MountXpPacket
  | MountNamePacket
  | MountParkPacket
  | MountParkSalePacket
  | MountParkClosePacket
  | StableMovePacket
  | ParkMovePacket;

// common/SocketManager.java:247-255; game/GameClient.java:9847-9855
function parseEquipped(line: string): MountEquippedPacket {
  const body = rest(line, "Re");
  if (body === "-") {
    return { kind: "mount.equipped", mount: null, error: false };
  }
  if (body === "Er") {
    return { kind: "mount.equipped", mount: null, error: true };
  }
  if (!body.startsWith("+")) return fail("Re: se esperaba +, - o Er");
  return {
    kind: "mount.equipped",
    mount: parseMount(body.slice(1)),
    error: false,
  };
}

// common/SocketManager.java:2068-2072
function parseDescription(line: string): MountDescriptionPacket {
  return { kind: "mount.description", mount: parseMount(rest(line, "Rd")) };
}

// common/SocketManager.java:2076-2079
function parseRide(line: string): MountRidePacket {
  const body = rest(line, "Rr");
  if (body !== "+" && body !== "-") return fail("Rr: se esperaba + o -");
  return { kind: "mount.ride", riding: body === "+" };
}

// common/SocketManager.java:229-233
function parseXp(line: string): MountXpPacket {
  return { kind: "mount.xp", percent: int(rest(line, "Rx"), "Rx.percent") };
}

// common/SocketManager.java:235-238
function parseName(line: string): MountNamePacket {
  return { kind: "mount.name", name: nonEmpty(rest(line, "Rn"), "Rn.name") };
}

// common/SocketManager.java:1983-2003
function parsePark(line: string): MountParkPacket {
  const body = rest(line, "Rp");
  const bar = body.indexOf("|");
  if (bar < 0) return fail("Rp: falta |");
  const [owner, price, size, maxObjects, guildName, emblem, zero] = splitExact(
    body.slice(bar + 1),
    ";",
    7,
    "Rp",
  );
  int(zero, "Rp.zero");
  return {
    kind: "mount.park",
    mapId: int(body.slice(0, bar), "Rp.map"),
    owner: int(owner, "Rp.owner"),
    price: int(price, "Rp.price"),
    size: int(size, "Rp.size"),
    maxObjects: int(maxObjects, "Rp.maxObjects"),
    guild:
      guildName === ""
        ? null
        : { name: guildName, emblem: parseEmblem(emblem) },
  };
}

// area/map/GameCase.java:1103,1116
function parseParkSale(line: string): MountParkSalePacket {
  const [map, price, zero] = splitExact(rest(line, "RD"), "|", 3, "RD");
  int(zero, "RD.zero");
  return {
    kind: "mount.parkSale",
    mapId: int(map, "RD.map"),
    price: int(price, "RD.price"),
  };
}

// common/SocketManager.java:2344 (GAME_SEND_R_PACKET), llamado desde game/GameClient.java:9770,9785,9886
function parseParkClose(line: string): MountParkClosePacket {
  if (line !== "Rv") fail("Rv: sobran caracteres");
  return { kind: "mount.parkClose" };
}

// common/SocketManager.java:676-680,2092-2100
function parseStableMove(line: string): StableMovePacket {
  const body = rest(line, "Ee");
  const sign = body.charAt(0);
  const data = body.slice(1);
  if (sign === "+") {
    return { kind: "exchange.stableMove", op: "add", mount: parseMount(data) };
  }
  if (sign === "~") {
    return { kind: "exchange.stableMove", op: "baby", mount: parseMount(data) };
  }
  if (sign === "-") {
    return {
      kind: "exchange.stableMove",
      op: "remove",
      id: int(data, "Ee.id"),
    };
  }
  return fail("Ee: se esperaba +, - o ~");
}

// common/SocketManager.java:2092-2100
function parseParkMove(line: string): ParkMovePacket {
  const body = rest(line, "Ef");
  const sign = body.charAt(0);
  const data = body.slice(1);
  if (sign === "+") {
    return { kind: "exchange.parkMove", op: "add", mount: parseMount(data) };
  }
  if (sign === "-") {
    return { kind: "exchange.parkMove", op: "remove", id: int(data, "Ef.id") };
  }
  return fail("Ef: se esperaba + o -");
}

/** Entradas de la familia. */
export const MOUNT_ENTRIES: readonly FamilyEntry<MountPacket>[] = [
  {
    prefix: "Re",
    kind: "mount.equipped",
    source: "common/SocketManager.java:247-255",
    parse: parseEquipped,
  },
  {
    prefix: "Rd",
    kind: "mount.description",
    source: "common/SocketManager.java:2068-2072",
    parse: parseDescription,
  },
  {
    prefix: "Rr",
    kind: "mount.ride",
    source: "common/SocketManager.java:2076-2079",
    parse: parseRide,
  },
  {
    prefix: "Rx",
    kind: "mount.xp",
    source: "common/SocketManager.java:229-233",
    parse: parseXp,
  },
  {
    prefix: "Rn",
    kind: "mount.name",
    source: "common/SocketManager.java:235-238",
    parse: parseName,
  },
  {
    prefix: "Rp",
    kind: "mount.park",
    source: "common/SocketManager.java:1983-2003",
    parse: parsePark,
  },
  {
    prefix: "RD",
    kind: "mount.parkSale",
    source: "area/map/GameCase.java:1103,1116",
    parse: parseParkSale,
  },
  {
    prefix: "Rv",
    kind: "mount.parkClose",
    source:
      "common/SocketManager.java:2344,game/GameClient.java:9770,9785,9886",
    parse: parseParkClose,
  },
  {
    prefix: "Ee",
    kind: "exchange.stableMove",
    source: "common/SocketManager.java:676-680,2092-2100",
    parse: parseStableMove,
  },
  {
    prefix: "Ef",
    kind: "exchange.parkMove",
    source: "common/SocketManager.java:676-680,2092-2100",
    parse: parseParkMove,
  },
];

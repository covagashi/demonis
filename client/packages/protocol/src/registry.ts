/**
 * Registro de paquetes del servidor y `parseServer` (contrato C3, docs/CONTRACTS.md).
 *
 * Reglas fijadas en el sprint 02 (T1). No se cambian sin una decisión en docs/decisions.md:
 *
 * 1. Despacho por prefijo más largo. Cada entrada tiene un `prefix` literal, sensible a
 *    mayúsculas (`As` y `ASK` son prefijos distintos). Para una línea se elige la entrada cuyo
 *    prefijo es el más largo de los que son prefijo de la línea. El empate es imposible: dos
 *    entradas con el mismo prefijo hacen que `createPacketParser` lance al construirse (y, por
 *    tanto, que `PACKET_TABLE` falle al importar el módulo). Lo comprueba el test
 *    `registry rejects duplicate prefixes`.
 * 2. `parseServer` nunca lanza. Si el parser de la entrada lanza (cualquier excepción, no solo
 *    `PacketFormatError`), devuelve `{ kind: "malformed", raw: line, prefix: entry.prefix,
 *    error: mensaje }`, con `mensaje` = `error.message` si es un `Error` y `String(error)` si no.
 *    También es `malformed` (con el mismo `prefix`) que el parser devuelva un `kind` distinto de
 *    `entry.kind` y de los de `entry.also`.
 * 3. Sin entrada para la línea (ningún prefijo casa, o línea vacía): `{ kind: "unknown", raw: line }`.
 *    El cliente no responde nada a un paquete desconocido (no imitar el `<2 letras>50` del Flash,
 *    `DataProcessor.as:16-19`).
 * 4. Los objetos devueltos son datos planos: sin clases, sin `Map`/`Set`/`Date`, sin funciones
 *    ni `undefined`. Son congelables (`Object.freeze`) y `JSON.parse(JSON.stringify(p))` da un
 *    objeto igual (`toEqual`). `parseServer` no los congela.
 * 5. Números: todo entero que quepa en `Number.MAX_SAFE_INTEGER` (incluidos los `long` de
 *    Java, como la experiencia o los ms de abono) va como `number`; los ids y valores que el
 *    servidor escribe en hexadecimal se convierten a `number`. Fuera de rango: error de
 *    formato (malformed). Las ayudas de `fields.ts` ya lo aplican.
 * 6. Campos opcionales: `campo?: T` significa que la propiedad no existe cuando no aplica;
 *    `campo: T | null` existe siempre. Cada tipo de paquete dice cuál usa.
 * 7. `parseServer` es puro y sin estado global: lo mismo sirve para 1 que para 8 sesiones.
 *    Todo lo que dependa de la sesión entra por `ParseContext`.
 * 8. Cada entrada declara `source` (fuente Java, ver `FamilyEntry.source` en entry.ts) y lleva
 *    además el comentario `// Archivo.java:N` encima del parser.
 *
 * Organización: los tipos y las entradas viven en `packets/<familia>.ts` (`XXX_ENTRIES`).
 * `PACKET_TABLE` las concatena en el orden de familias de abajo; ese orden no afecta al
 * despacho (regla 1). Para añadir una familia nueva: crear `packets/<familia>.ts` con su unión
 * `XxxPacket` y su `XXX_ENTRIES`, añadir la unión a `ServerPacket` y la lista a `PACKET_TABLE`.
 *
 * Convenciones del test golden: packages/protocol/test/golden/README.md.
 */
import type { ParseContext } from "./context";
import { ACCOUNT_ENTRIES, type AccountPacket } from "./packets/account";
import {
  ACHIEVEMENT_ENTRIES,
  type AchievementPacket,
} from "./packets/achievements";
import { ACTOR_ENTRIES, type ActorPacket } from "./packets/actor";
import { BANK_CRAFT_ENTRIES, type BankCraftPacket } from "./packets/bankCraft";
import { BASIC_ENTRIES, type BasicPacket } from "./packets/basic";
import { CHAR_ENTRIES, type CharPacket } from "./packets/char";
import { CHAT_ENTRIES, type ChatPacket } from "./packets/chat";
import { CONTROL_ENTRIES, type ControlPacket } from "./packets/control";
import {
  DONATIONS_ENTRIES,
  type DonationsPacket,
} from "./packets/demonis/donations";
import {
  DUAL_CLASS_ENTRIES,
  type DualClassPacket,
} from "./packets/demonis/dualClass";
import {
  GLADIATROOL_ENTRIES,
  type GladiaPacket,
} from "./packets/demonis/gladiatrool";
import { LEAGUE_ENTRIES, type LeaguePacket } from "./packets/demonis/league";
import {
  NAVIGATION_ENTRIES,
  type NavigationPacket,
} from "./packets/demonis/navigation";
import {
  PRESTIGE_ENTRIES,
  type PrestigePacket,
} from "./packets/demonis/prestige";
import {
  RUNE_SHIELD_ENTRIES,
  type RuneShieldConfigPacket,
} from "./packets/demonis/runeShield";
import { DIALOG_ENTRIES, type DialogPacket } from "./packets/dialog";
import { EXCHANGE_ENTRIES, type ExchangePacket } from "./packets/exchange";
import { FIGHT_ENTRIES, type FightPacket } from "./packets/fight";
import { FM_ENTRIES, type FmPacket } from "./packets/fm";
import { FRIENDS_ENTRIES, type FriendsPacket } from "./packets/friends";
import { GAME_ENTRIES, type GamePacket } from "./packets/game";
import { GUILD_ENTRIES, type GuildPacket } from "./packets/guild";
import { HDV_ENTRIES, type HdvPacket } from "./packets/hdv";
import { HEROES_ENTRIES, type HeroesPacket } from "./packets/heroes";
import { HOUSE_ENTRIES, type HousePacket } from "./packets/house";
import { HUD_ENTRIES, type HudPacket } from "./packets/hud";
import { ITEM_ENTRIES, type ItemPacket } from "./packets/item";
import { JOB_ENTRIES, type JobPacket } from "./packets/job";
import { LOGIN_ENTRIES, type LoginPacket } from "./packets/login";
import { MAP_ENTRIES, type MapPacket } from "./packets/map";
import { MOUNT_ENTRIES, type MountPacket } from "./packets/mount";
import { MOVE_ENTRIES, type MovePacket } from "./packets/move";
import { PARTY_ENTRIES, type PartyPacket } from "./packets/party";
import { QUEST_ENTRIES, type QuestPacket } from "./packets/quest";
import { STATS_ENTRIES, type StatsPacket } from "./packets/stats";
import {
  WORLD_ENTRY_ENTRIES,
  type WorldEntryPacket,
} from "./packets/worldEntry";
import { ZAAP_ENTRIES, type ZaapPacket } from "./packets/zaap";

export type { FamilyEntry } from "./entry";

/** Línea sin entrada en el registro (regla 3). */
export interface UnknownPacket {
  kind: "unknown";
  raw: string;
}

/** Línea con entrada cuyo parser falló (regla 2). */
export interface MalformedPacket {
  kind: "malformed";
  raw: string;
  prefix: string;
  error: string;
}

/** Todo lo que puede devolver `parseServer`: unión de las uniones de cada familia. */
export type ServerPacket =
  | LoginPacket
  | AccountPacket
  | CharPacket
  | MapPacket
  | ActorPacket
  | MovePacket
  | ChatPacket
  | StatsPacket
  | HudPacket
  | BasicPacket
  | GamePacket
  | FightPacket
  | ControlPacket
  | HeroesPacket
  | ItemPacket
  | JobPacket
  | PartyPacket
  | ExchangePacket
  | DialogPacket
  | FriendsPacket
  | GuildPacket
  | HousePacket
  | MountPacket
  | ZaapPacket
  | HdvPacket
  | FmPacket
  | BankCraftPacket
  | AchievementPacket
  | DualClassPacket
  | PrestigePacket
  | DonationsPacket
  | LeaguePacket
  | QuestPacket
  | GladiaPacket
  | NavigationPacket
  | RuneShieldConfigPacket
  | WorldEntryPacket
  | UnknownPacket
  | MalformedPacket;

/** Cualquier `kind` de `ServerPacket`. */
export type PacketKind = ServerPacket["kind"];

/** Paquete de un `kind` concreto, por ejemplo `PacketOf<"char.list">`. */
export type PacketOf<K extends ServerPacket["kind"]> = Extract<
  ServerPacket,
  { kind: K }
>;

/** Entrada del registro (C3 más las ampliaciones del sprint 02: `source` y `also`). */
export interface PacketEntry<
  K extends ServerPacket["kind"] = ServerPacket["kind"],
> {
  /** Literal, sensible a mayúsculas. */
  prefix: string;
  kind: K;
  /** Kinds adicionales que puede devolver la misma entrada. */
  also?: readonly ServerPacket["kind"][];
  /** `"fichero.java:línea[-línea]"` relativo a `02-game/src` o `01-login/src/org/starloco/locos`. */
  source: string;
  /** Puede lanzar; `parseServer` lo envuelve. */
  parse(line: string, ctx: ParseContext): ServerPacket;
}

/** Función de parseo con la semántica de `parseServer`. */
export type PacketParser = (line: string, ctx: ParseContext) => ServerPacket;

/** Lista ordenada de entradas de todas las familias. */
export const PACKET_TABLE: readonly PacketEntry[] = Object.freeze([
  ...LOGIN_ENTRIES,
  ...ACCOUNT_ENTRIES,
  ...CHAR_ENTRIES,
  ...MAP_ENTRIES,
  ...ACTOR_ENTRIES,
  ...MOVE_ENTRIES,
  ...CHAT_ENTRIES,
  ...STATS_ENTRIES,
  ...HUD_ENTRIES,
  ...BASIC_ENTRIES,
  ...GAME_ENTRIES,
  ...FIGHT_ENTRIES,
  ...CONTROL_ENTRIES,
  ...HEROES_ENTRIES,
  ...ITEM_ENTRIES,
  ...JOB_ENTRIES,
  ...PARTY_ENTRIES,
  ...EXCHANGE_ENTRIES,
  ...DIALOG_ENTRIES,
  ...FRIENDS_ENTRIES,
  ...GUILD_ENTRIES,
  ...HOUSE_ENTRIES,
  ...MOUNT_ENTRIES,
  ...ZAAP_ENTRIES,
  ...HDV_ENTRIES,
  ...FM_ENTRIES,
  ...BANK_CRAFT_ENTRIES,
  ...ACHIEVEMENT_ENTRIES,
  ...DUAL_CLASS_ENTRIES,
  ...PRESTIGE_ENTRIES,
  ...DONATIONS_ENTRIES,
  ...LEAGUE_ENTRIES,
  ...QUEST_ENTRIES,
  ...GLADIATROOL_ENTRIES,
  ...NAVIGATION_ENTRIES,
  ...RUNE_SHIELD_ENTRIES,
  ...WORLD_ENTRY_ENTRIES,
]);

const RESERVED_KINDS: readonly string[] = ["unknown", "malformed"];

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Construye un parser con las reglas de la cabecera sobre `table`. Lanza `Error` si dos
 * entradas comparten prefijo, si un prefijo está vacío o si una entrada declara `unknown` o
 * `malformed` como kind. `parseServer` es `createPacketParser(PACKET_TABLE)`; los tests usan
 * esta función con tablas pequeñas.
 */
export function createPacketParser(
  table: readonly PacketEntry[],
): PacketParser {
  const byPrefix = new Map<string, PacketEntry>();
  for (const entry of table) {
    if (entry.prefix.length === 0) {
      throw new Error(`registro: prefijo vacio en la entrada ${entry.kind}`);
    }
    if (RESERVED_KINDS.includes(entry.kind)) {
      throw new Error(
        `registro: kind reservado ${entry.kind} en el prefijo ${entry.prefix}`,
      );
    }
    const previous = byPrefix.get(entry.prefix);
    if (previous !== undefined) {
      throw new Error(
        `registro: prefijo duplicado ${JSON.stringify(entry.prefix)} (${previous.kind} y ${entry.kind})`,
      );
    }
    byPrefix.set(entry.prefix, entry);
  }
  const lengths = [...new Set([...byPrefix.keys()].map((p) => p.length))].sort(
    (a, b) => b - a,
  );

  return (line, ctx) => {
    for (const length of lengths) {
      if (line.length < length) continue;
      const entry = byPrefix.get(line.slice(0, length));
      if (entry === undefined) continue;
      try {
        const packet = entry.parse(line, ctx);
        if (
          packet.kind !== entry.kind &&
          !(entry.also ?? []).includes(packet.kind)
        ) {
          return {
            kind: "malformed",
            raw: line,
            prefix: entry.prefix,
            error: `kind inesperado ${packet.kind} (la entrada declara ${entry.kind})`,
          };
        }
        return packet;
      } catch (error) {
        return {
          kind: "malformed",
          raw: line,
          prefix: entry.prefix,
          error: errorMessage(error),
        };
      }
    }
    return { kind: "unknown", raw: line };
  };
}

const defaultParser = createPacketParser(PACKET_TABLE);

/** Una línea del servidor (sin `\0`) a un paquete tipado. Nunca lanza (regla 2). */
export function parseServer(line: string, ctx: ParseContext): ServerPacket {
  return defaultParser(line, ctx);
}

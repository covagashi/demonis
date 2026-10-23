import type { FamilyEntry } from "../entry";
import { fail, int } from "../fields";
import type { JobHarvestEndPacket } from "./job";

/**
 * Paquetes del modo Héroes de Demonis (prefijo `Y`, sprint 20, T3). Fuentes relativas a
 * `02-game/src/`.
 */

/** Longitud del uuid de petición (`feature/heroes/HeroTeamProtocol.java:20`). */
const UUID_LENGTH = 36;
const UUID_RE = /^[0-9a-f-]{36}$/;
/** Tope del JSON que se interpreta (sprint 20, «`YHT`: protocolo de equipo»). */
const JSON_MAX = 65_536;

/**
 * `YHT|<uuid>|<json>`: respuesta del servidor a una petición de equipo. `json` es el cuerpo ya
 * interpretado (`null` si no es JSON válido o pasa de 65 536 caracteres); `raw` es el cuerpo tal
 * cual llegó (puede contener `|`).
 */
export interface HeroesTeamPacket {
  kind: "heroes.team";
  uuid: string;
  json: unknown;
  raw: string;
}

/** `YHQ|<idPersonajeOrigen>|<ticket>`: ticket de diálogo de misión de la principal. */
export interface HeroesQuestTicketPacket {
  kind: "heroes.questTicket";
  characterId: string;
  ticket: string;
}

export type HeroesPacket =
  | HeroesTeamPacket
  | HeroesQuestTicketPacket
  | JobHarvestEndPacket;

// feature/heroes/HeroTeamProtocol.java:29
function parseTeam(line: string): HeroesTeamPacket {
  const uuid = line.slice(4, 4 + UUID_LENGTH);
  if (!UUID_RE.test(uuid)) fail(`YHT: uuid invalido ${JSON.stringify(uuid)}`);
  if (line.charAt(4 + UUID_LENGTH) !== "|") {
    fail("YHT: falta el separador tras el uuid");
  }
  const raw = line.slice(5 + UUID_LENGTH);
  let json: unknown = null;
  if (raw.length <= JSON_MAX) {
    try {
      json = JSON.parse(raw);
    } catch {
      json = null;
    }
  }
  return { kind: "heroes.team", uuid, json, raw };
}

// feature/heroes/HeroQuestSync.java:61
// job/JobAction.java:299: `YHQ|<mapa>|<celda>|<idAcción>` (tres números) es el fin de una
// recolección de Demonis, no un ticket.
function parseQuestTicket(
  line: string,
): HeroesQuestTicketPacket | JobHarvestEndPacket {
  const body = line.slice(4);
  const nums = /^(\d+)\|(\d+)\|(\d+)$/.exec(body);
  if (nums !== null) {
    return {
      kind: "job.harvestEnd",
      mapId: int(nums[1], "YHQ.map"),
      cell: int(nums[2], "YHQ.cell"),
      actionId: int(nums[3], "YHQ.action"),
    };
  }
  const sep = body.indexOf("|");
  if (sep < 0) fail("YHQ: falta el ticket");
  const characterId = body.slice(0, sep);
  const ticket = body.slice(sep + 1);
  if (!/^[0-9]{1,10}$/.test(characterId)) {
    fail(`YHQ: id de personaje invalido ${JSON.stringify(characterId)}`);
  }
  if (!UUID_RE.test(ticket)) {
    fail(`YHQ: ticket invalido ${JSON.stringify(ticket)}`);
  }
  return { kind: "heroes.questTicket", characterId, ticket };
}

export const HEROES_ENTRIES: readonly FamilyEntry<HeroesPacket>[] = [
  {
    prefix: "YHT|",
    kind: "heroes.team",
    source: "feature/heroes/HeroTeamProtocol.java:29",
    parse: parseTeam,
  },
  {
    prefix: "YHQ|",
    kind: "heroes.questTicket",
    also: ["job.harvestEnd"],
    source: "feature/heroes/HeroQuestSync.java:61; job/JobAction.java:299",
    parse: parseQuestTicket,
  },
];

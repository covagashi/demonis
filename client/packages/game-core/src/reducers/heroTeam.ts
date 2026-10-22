/**
 * Reducers de `YHT` y `YHQ` (sprint 20, T3). Guardan la respuesta ya interpretada en
 * `demonis.heroTeam.replies` (FIFO de 32 por uuid) y los tickets de misión en `questTickets`
 * (FIFO de 8). Fuentes: `feature/heroes/HeroTeamProtocol.java:29-37` y
 * `feature/heroes/HeroQuestSync.java:61`; forma del JSON en `state/heroTeam.ts`.
 */

import type { PacketOf } from "@dc/protocol";

import {
  type ActionStatus,
  HERO_TEAM_LIMITS,
  type HeroQuestTicket,
  type HeroTeamConsumable,
  type HeroTeamFight,
  type HeroTeamFighter,
  type HeroTeamReply,
  type HeroTeamSet,
  type HeroTeamSnapshot,
} from "../state/heroTeam";
import type { SessionState } from "../state/types";

const STATUSES: readonly string[] = [
  "confirmed",
  "already",
  "refused",
  "uncertain",
  "partial",
];

type Json = Readonly<Record<string, unknown>>;

const isObject = (v: unknown): v is Json =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
const bool = (v: unknown): boolean | null =>
  typeof v === "boolean" ? v : null;

function toFighter(v: unknown): HeroTeamFighter | null {
  if (!isObject(v)) return null;
  const id = num(v.id);
  if (id === null) return null;
  return {
    id,
    name: str(v.name) ?? "",
    summon: v.summon === true,
    dead: v.dead === true,
  };
}

function toFight(v: unknown): HeroTeamFight | null {
  if (!isObject(v)) return null;
  const id = str(v.id);
  if (id === null) return null;
  return {
    id,
    state: num(v.state) ?? 0,
    actor: num(v.actor),
    next: num(v.next),
    spectator: v.spectator === true,
    dead: v.dead === true,
    actorInfo: toFighter(v.actorInfo),
    nextInfo: toFighter(v.nextInfo),
    disconnected: v.disconnected === true,
    carried: v.carried === true,
    carrying: v.carrying === true,
  };
}

/** Foto `read` (`HeroTeamProtocol.java:45-77`); `null` si no tiene su forma. */
function toSnapshot(v: Json): HeroTeamSnapshot | null {
  const character = str(v.character);
  const name = str(v.name);
  const level = num(v.level);
  const observedAt = num(v.observedAt);
  if (
    character === null ||
    name === null ||
    level === null ||
    observedAt === null ||
    "status" in v
  ) {
    return null;
  }
  let map: HeroTeamSnapshot["map"] = null;
  if (isObject(v.map)) {
    const id = num(v.map.id);
    const x = num(v.map.x);
    const y = num(v.map.y);
    if (id !== null && x !== null && y !== null) map = { id, x, y };
  }
  const group = Array.isArray(v.group)
    ? v.group.filter((n): n is number => num(n) !== null)
    : [];
  return {
    character,
    name,
    level,
    observedAt,
    hp: num(v.hp) ?? 0,
    hpMax: num(v.hpMax) ?? 0,
    energy: num(v.energy) ?? 0,
    energyMax: num(v.energyMax) ?? 0,
    pods: num(v.pods) ?? 0,
    podsMax: num(v.podsMax) ?? 0,
    kamas: str(v.kamas) ?? String(num(v.kamas) ?? 0),
    job: v.job ?? null,
    map,
    group,
    chief: num(v.chief),
    master: num(v.master),
    worldManaged: bool(v.worldManaged) ?? false,
    worldFollowing: bool(v.worldFollowing) ?? false,
    cell: num(v.cell),
    worldBusy: str(v.worldBusy),
    fight: toFight(v.fight),
    pa: num(v.pa),
    pm: num(v.pm),
  };
}

function toSets(v: unknown): readonly HeroTeamSet[] | null {
  if (!Array.isArray(v)) return null;
  const sets: HeroTeamSet[] = [];
  for (const raw of v) {
    if (!isObject(raw)) continue;
    const number = num(raw.number);
    const name = str(raw.name);
    const fingerprint = str(raw.fingerprint);
    if (number !== null && name !== null && fingerprint !== null) {
      sets.push({ number, name, fingerprint });
    }
  }
  return sets;
}

function toItems(v: unknown): readonly HeroTeamConsumable[] | null {
  if (!Array.isArray(v)) return null;
  const items: HeroTeamConsumable[] = [];
  for (const raw of v) {
    if (!isObject(raw)) continue;
    const id = str(raw.id) ?? (num(raw.id) === null ? null : String(raw.id));
    const template = num(raw.template);
    const quantity = num(raw.quantity);
    if (id !== null && template !== null && quantity !== null) {
      items.push({ id, template, name: str(raw.name) ?? "", quantity });
    }
  }
  return items;
}

/** Interpreta `YHT|<uuid>|<json>`; nunca lanza. */
export function interpretTeamReply(
  packet: PacketOf<"heroes.team">,
  now: number,
): HeroTeamReply {
  const base = {
    uuid: packet.uuid,
    at: now,
    raw: packet.raw,
    json: packet.json,
    local: null,
  } as const;
  const empty = {
    character: null,
    status: null,
    message: null,
    error: null,
    grant: null,
    snapshot: null,
    sets: null,
    items: null,
  } as const;
  const json = packet.json;
  if (!isObject(json)) {
    return { ...base, ...empty, error: "Respuesta no válida del servidor" };
  }
  const status = str(json.status);
  return {
    ...base,
    character: str(json.character),
    status:
      status !== null && STATUSES.includes(status)
        ? (status as ActionStatus)
        : null,
    message: str(json.message),
    error: str(json.error),
    grant: str(json.grant),
    snapshot: toSnapshot(json),
    sets: toSets(json.sets),
    items: toItems(json.items),
  };
}

/** `YHT`: guarda la respuesta; un uuid repetido pasa a ser el más reciente. */
export function reduceHeroTeamReply(
  state: SessionState,
  packet: PacketOf<"heroes.team">,
  now: number,
): SessionState {
  const replies = new Map(state.demonis.heroTeam.replies);
  replies.delete(packet.uuid);
  replies.set(packet.uuid, interpretTeamReply(packet, now));
  while (replies.size > HERO_TEAM_LIMITS.replies) {
    const oldest = replies.keys().next();
    if (oldest.done === true) break;
    replies.delete(oldest.value);
  }
  return {
    ...state,
    demonis: {
      ...state.demonis,
      heroTeam: { ...state.demonis.heroTeam, replies },
    },
  };
}

/** `YHQ`: guarda el ticket (FIFO de 8). */
export function reduceHeroQuestTicket(
  state: SessionState,
  packet: PacketOf<"heroes.questTicket">,
  now: number,
): SessionState {
  const ticket: HeroQuestTicket = {
    characterId: packet.characterId,
    ticket: packet.ticket,
    at: now,
  };
  const questTickets = [...state.demonis.heroTeam.questTickets, ticket].slice(
    -HERO_TEAM_LIMITS.questTickets,
  );
  return {
    ...state,
    demonis: {
      ...state.demonis,
      heroTeam: { ...state.demonis.heroTeam, questTickets },
    },
  };
}

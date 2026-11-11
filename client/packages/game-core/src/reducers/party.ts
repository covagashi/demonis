/**
 * Reducer del grupo (sprint 20 T4, subconjunto del sprint 23 T2): `PIK`, `PCK`, `PL`, `PM`,
 * `PR`, `PV`. Fuentes en `packets/party.ts` de `@dc/protocol`. Una invitación sin grupo deja un
 * `PartyState` con `leaderId: null` y sin miembros (`docs/heroes.md` §13.6).
 */

import type { PacketOf } from "@dc/protocol";

import type {
  MapHighlight,
  PartyMember,
  PartyState,
  SessionState,
} from "../state/types";

const EMPTY_PARTY: PartyState = {
  leaderId: null,
  leaderName: null,
  members: new Map(),
  invite: null,
  following: null,
  locations: [],
};

function isInviteOnly(party: PartyState): boolean {
  return party.leaderId === null && party.members.size === 0;
}

function leaderNameOf(
  party: PartyState,
  members: ReadonlyMap<number, PartyMember>,
): string | null {
  if (party.leaderId === null) return party.leaderName;
  return members.get(party.leaderId)?.name ?? party.leaderName;
}

export function reducePartyInvite(
  state: SessionState,
  packet: PacketOf<"party.invite">,
): SessionState {
  const invite = { from: packet.from, to: packet.to };
  const invited = state.character?.name === packet.to;
  if (state.party === null) {
    if (!invited) return state;
    return { ...state, party: { ...EMPTY_PARTY, invite } };
  }
  return { ...state, party: { ...state.party, invite } };
}

export function reducePartyCreate(
  state: SessionState,
  packet: PacketOf<"party.create">,
): SessionState {
  return {
    ...state,
    party: { ...EMPTY_PARTY, leaderName: packet.leaderName },
  };
}

export function reducePartyLeader(
  state: SessionState,
  packet: PacketOf<"party.leader">,
): SessionState {
  const party = state.party ?? EMPTY_PARTY;
  const next = { ...party, leaderId: packet.leaderId };
  return {
    ...state,
    party: { ...next, leaderName: leaderNameOf(next, party.members) },
  };
}

export function reducePartyMembers(
  state: SessionState,
  packet: PacketOf<"party.members">,
): SessionState {
  const party = state.party ?? EMPTY_PARTY;
  const members = new Map(party.members);
  if (packet.op === "-") {
    for (const id of packet.ids) members.delete(id);
    if (party.following !== null && !members.has(party.following)) {
      return {
        ...state,
        party: {
          ...party,
          members,
          following: null,
          leaderName: leaderNameOf(party, members),
        },
      };
    }
  } else {
    for (const m of packet.members) {
      members.set(m.id, {
        id: m.id,
        name: m.name,
        gfx: m.gfx,
        colors: [m.colors[0], m.colors[1], m.colors[2]],
        accessories: m.accessories,
        hp: { cur: m.hp.cur, max: m.hp.max },
        level: m.level,
        initiative: m.initiative,
        prospection: m.prospection,
      });
    }
  }
  const next = { ...party, members };
  return {
    ...state,
    party: { ...next, leaderName: leaderNameOf(next, members) },
  };
}

/** `PR`: la invitación se borra; si era lo único que había, el grupo desaparece. */
export function reducePartyRefused(state: SessionState): SessionState {
  if (state.party === null) return state;
  const party = { ...state.party, invite: null };
  return { ...state, party: isInviteOnly(party) ? null : party };
}

/** `PV` (sin id o con id de quien expulsa): el personaje ya no tiene grupo. */
export function reducePartyLeave(state: SessionState): SessionState {
  return state.party === null ? state : { ...state, party: null };
}

/** `PF+<id>` / `PF-`: a quién sigo. Sin grupo no hay nada que anotar. */
export function reducePartyFollow(
  state: SessionState,
  packet: PacketOf<"party.follow">,
): SessionState {
  if (state.party === null) return state;
  return {
    ...state,
    party: { ...state.party, following: packet.on ? packet.targetId : null },
  };
}

/**
 * `IH` del grupo: posiciones de los miembros (vacío las borra). Sin grupo no toca `party`, pero la
 * lista de banderas se reemplaza siempre, como `aks_infos_highlightCoords` en el Flash.
 */
export function reduceInfoHighlight(
  state: SessionState,
  packet: PacketOf<"info.highlight">,
): SessionState {
  const highlights: readonly MapHighlight[] = packet.locations.map((l) => ({
    kind: "group",
    x: l.x,
    y: l.y,
    label: l.name,
  }));
  if (state.party === null) return { ...state, highlights };
  return {
    ...state,
    highlights,
    party: {
      ...state.party,
      locations: packet.locations.map((l) => ({ ...l })),
    },
  };
}

/** `IH` del fantasma (`ALL_PHOENIX`): banderas de fénix en el mapa del mundo. */
export function reduceInfoPhoenix(
  state: SessionState,
  packet: PacketOf<"info.phoenix">,
): SessionState {
  return {
    ...state,
    highlights: packet.flags.map((f) => ({ kind: "phoenix", x: f.x, y: f.y })),
  };
}

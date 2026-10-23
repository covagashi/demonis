/**
 * Reducer del gremio (sprint 23 T5). Fuentes en `packets/guild.ts` de `@dc/protocol` y en el
 * informe `sprints/reports/sprint-23-t1.md`. Puro: no muta.
 *
 * Reglas del servidor que condicionan el estado (verificadas en el Java 1.8.102):
 * - No existe `gIM-`: salir o expulsar no refresca a los demás miembros. Por eso `gK` quita al
 *   expulsado del mapa `members` aquí; los demás cambios se ven al volver a pedir `gIM`.
 * - `gKK<expulsor>` sin segundo campo le llega al expulsado: pierde el gremio. `gKK<yo>|<yo>`
 *   (salir) también.
 * - `gS` llega al entrar en el mundo, al crear o unirse y tras un `gP` (derechos nuevos).
 */

import type { PacketOf } from "@dc/protocol";

import type {
  GuildCollectorFight,
  GuildMember,
  GuildState,
  SessionState,
  SocialState,
} from "../state/types";

export type GuildReducerPacket = PacketOf<
  | "guild.createOpen"
  | "guild.createClose"
  | "guild.createResult"
  | "guild.stats"
  | "guild.info"
  | "guild.announce"
  | "guild.members"
  | "guild.boosts"
  | "guild.farms"
  | "guild.houses"
  | "guild.collectors"
  | "guild.collectorAttack"
  | "guild.collectorDefense"
  | "guild.collectorEvent"
  | "guild.inviteResult"
  | "guild.invited"
  | "guild.joined"
  | "guild.kick"
>;

function setSocial(
  state: SessionState,
  patch: Partial<SocialState>,
): SessionState {
  return { ...state, social: { ...state.social, ...patch } };
}

function withGuild(
  state: SessionState,
  patch: Partial<GuildState>,
): SessionState {
  const guild = state.social.guild;
  // Sin gremio no hay dónde guardar la sección (llegó tarde, tras `gK`).
  if (guild === null) return state;
  return setSocial(state, { guild: { ...guild, ...patch } });
}

function newGuild(name: string): Omit<GuildState, "emblem" | "myRights"> {
  return {
    name,
    level: null,
    xp: null,
    haveTenMembers: false,
    note: null,
    announce: null,
    members: null,
    boosts: null,
    farms: null,
    houses: null,
    collectors: null,
    collectorFights: new Map(),
  };
}

function reduceStats(
  state: SessionState,
  packet: PacketOf<"guild.stats">,
): SessionState {
  const emblem = {
    bg: packet.emblem.background,
    bgColor: packet.emblem.backgroundColor,
    symbol: packet.emblem.symbol,
    symbolColor: packet.emblem.symbolColor,
  };
  const known = state.social.guild;
  // Un `gS` del mismo gremio conserva las secciones ya cargadas; otro nombre las reinicia.
  const base =
    known !== null && known.name === packet.name
      ? known
      : newGuild(packet.name);
  return setSocial(state, {
    guild: { ...base, emblem, myRights: packet.rights },
    guildInvite: null,
  });
}

function reduceKick(
  state: SessionState,
  packet: PacketOf<"guild.kick">,
): SessionState {
  if (packet.result !== "kicked") {
    return setSocial(state, {
      guildResult: {
        op: "kick",
        result: packet.result,
        by: null,
        target: null,
      },
    });
  }
  const me = state.character?.name ?? null;
  const result = {
    op: "kick" as const,
    result: "kicked" as const,
    by: packet.by,
    target: packet.target,
  };
  // Sin segundo campo me expulsan a mí; `gKK<yo>|<yo>` es salir yo mismo.
  if (packet.target === null || packet.target === me) {
    return setSocial(state, { guild: null, guildResult: result });
  }
  const guild = state.social.guild;
  if (guild === null || guild.members === null) {
    return setSocial(state, { guildResult: result });
  }
  const members = new Map<number, GuildMember>();
  for (const [id, member] of guild.members) {
    if (member.name !== packet.target) members.set(id, member);
  }
  return setSocial(state, {
    guild: { ...guild, members },
    guildResult: result,
  });
}

function fightOf(
  state: SessionState,
  collectorId: number,
): GuildCollectorFight {
  return (
    state.social.guild?.collectorFights.get(collectorId) ?? {
      attackers: [],
      defenders: [],
    }
  );
}

function withFight(
  state: SessionState,
  collectorId: number,
  fight: GuildCollectorFight,
): SessionState {
  const guild = state.social.guild;
  if (guild === null) return state;
  const collectorFights = new Map(guild.collectorFights).set(
    collectorId,
    fight,
  );
  return setSocial(state, { guild: { ...guild, collectorFights } });
}

export function reduceGuild(
  state: SessionState,
  packet: GuildReducerPacket,
): SessionState {
  switch (packet.kind) {
    case "guild.createOpen":
      return setSocial(state, { guildCreate: { open: true, error: null } });
    case "guild.createClose":
      return setSocial(state, {
        guildCreate: { ...state.social.guildCreate, open: false },
      });
    case "guild.createResult":
      return setSocial(state, {
        guildCreate: {
          ...state.social.guildCreate,
          error: packet.result === "ok" ? null : packet.result,
        },
      });
    case "guild.stats":
      return reduceStats(state, packet);
    case "guild.info":
      return withGuild(state, {
        level: packet.level,
        xp: packet.xp,
        haveTenMembers: packet.haveTenMembers,
        note: packet.note,
      });
    case "guild.announce":
      return withGuild(state, {
        announce: {
          date: packet.date,
          author: packet.author,
          text: packet.text,
        },
      });
    case "guild.members":
      return withGuild(state, {
        members: new Map(packet.members.map((m) => [m.id, m])),
      });
    case "guild.boosts": {
      const { kind: _kind, ...boosts } = packet;
      return withGuild(state, { boosts });
    }
    case "guild.farms":
      return withGuild(state, {
        farms: { max: packet.max, farms: packet.farms },
      });
    case "guild.houses":
      return withGuild(state, { houses: packet.houses });
    case "guild.collectors":
      return withGuild(state, {
        collectors: {
          current: packet.current,
          max: packet.max,
          cost: packet.cost,
          list: packet.collectors,
        },
      });
    case "guild.collectorAttack":
      return withFight(state, packet.collectorId, {
        ...fightOf(state, packet.collectorId),
        attackers: packet.attackers,
      });
    case "guild.collectorDefense": {
      const fight = fightOf(state, packet.collectorId);
      if (packet.op === "+") {
        return withFight(state, packet.collectorId, {
          ...fight,
          defenders: packet.defenders,
        });
      }
      return withFight(state, packet.collectorId, {
        ...fight,
        defenders: fight.defenders.filter((d) => d.id !== packet.playerId),
      });
    }
    case "guild.collectorEvent":
      // Avisos de colocar, retirar y atacar: la UI de T9 los pide de nuevo con `gIT`.
      return state;
    case "guild.inviteResult":
      return setSocial(state, {
        guildResult: {
          op: "invite",
          result: packet.result,
          name: packet.name ?? null,
        },
      });
    case "guild.invited":
      return setSocial(state, {
        guildInvite: {
          fromId: packet.fromId,
          fromName: packet.fromName,
          guildName: packet.guildName,
        },
      });
    case "guild.joined":
      return setSocial(state, { guildInvite: null });
    case "guild.kick":
      return reduceKick(state, packet);
  }
}

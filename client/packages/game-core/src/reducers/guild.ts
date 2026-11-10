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
 * - Avisos de recaudador (sprint 49): `gA` (atacado, superviviente, muerto) y `gT` (colocado,
 *   retirado, recolectado) van al chat del gremio con el texto del lang del Flash
 *   (`Guild.as:806-874`); el de ataque es un enlace a la pestaña Recaudadores. `gUT`/`gUF` piden
 *   abrir el gremio en Casas o Cercados.
 */

import type { PacketOf } from "@dc/protocol";

import { pushGuildLangLine } from "../chat/reducer";
import type {
  GuildCollectorFight,
  GuildMember,
  GuildState,
  GuildTabName,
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
  | "guild.collectorAlert"
  | "guild.openTab"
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

/** Pide abrir el gremio en `tab` (`gU` o el enlace del chat). */
export function requestGuildTab(
  state: SessionState,
  tab: GuildTabName,
): SessionState {
  const seq = (state.social.guildTab?.seq ?? 0) + 1;
  return setSocial(state, { guildTab: { tab, seq } });
}

const ALERT_KEYS = {
  attacked: {
    key: "TAX_ATTACKED",
    fallback: "El recaudador %1 está siendo atacado en %2",
  },
  survived: {
    key: "TAX_ATTACKED_SUVIVED",
    fallback: "¡El recaudador %1 atacado en %2 ha sobrevivido!",
  },
  died: {
    key: "TAX_ATTACKED_DIED",
    fallback: "¡El recaudador %1 atacado en %2 no ha sobrevivido!",
  },
} as const;

// `Guild.as:806-830` (onTaxCollectorAttacked).
function reduceAlert(
  state: SessionState,
  packet: PacketOf<"guild.collectorAlert">,
  now: number,
): SessionState {
  const { key, fallback } = ALERT_KEYS[packet.result];
  return pushGuildLangLine(
    packet.result === "attacked" ? state : withoutFight(state, packet.nameIds),
    {
      key,
      fallback,
      params: [{ collector: packet.nameIds }, `(${packet.x}, ${packet.y})`],
      ...(packet.result === "attacked"
        ? { link: "guildCollectors" as const }
        : {}),
    },
    now,
  );
}

// `Guild.as:831-874` (onTaxCollectorInfo): `S` colocado, `R` retirado, `G` recolectado.
function reduceEvent(
  state: SessionState,
  packet: PacketOf<"guild.collectorEvent">,
  now: number,
): SessionState {
  if (packet.nameIds === null || packet.x === null || packet.y === null) {
    return state;
  }
  const where = `(${packet.x}, ${packet.y})`;
  const who = packet.by ?? "?";
  const name = { collector: packet.nameIds };
  switch (packet.type) {
    case "S":
      return pushGuildLangLine(
        state,
        {
          key: "TAXCOLLECTOR_ADDED",
          fallback: "El recaudador %1 ha sido posicionado en %2 por %3.",
          params: [name, where, who],
        },
        now,
      );
    case "R":
      return pushGuildLangLine(
        state,
        {
          key: "TAXCOLLECTOR_REMOVED",
          fallback: "El recaudador %1 en %2 ha sido retirado por %3.",
          params: [name, where, who],
        },
        now,
      );
    case "G": {
      // El Flash pone el nombre de cada objeto (`getItemUnicText`); sin lang aquí, la plantilla.
      const loot = packet.harvest ?? { xp: 0, items: [] };
      const items = loot.items.map((i) => `${i.quantity} x #${i.templateId}`);
      const what = [`${loot.xp} puntos de experiencia`, ...items].join(", ");
      return pushGuildLangLine(
        state,
        {
          key: "TAXCOLLECTOR_RECOLTED",
          fallback:
            "%3 ha cobrado el impuesto sobre el recaudador %1 en %2 y ha conseguido: %4",
          params: [name, where, who, `${what}.`],
        },
        now,
      );
    }
    default:
      return state;
  }
}

/** Al acabar la pelea (`gAS`/`gAD`) se olvidan atacantes y defensores de ese recaudador. */
function withoutFight(
  state: SessionState,
  nameIds: readonly [number, number],
): SessionState {
  const guild = state.social.guild;
  const collector = guild?.collectors?.list.find(
    (c) => c.nameId1 === nameIds[0] && c.nameId2 === nameIds[1],
  );
  if (
    guild === null ||
    collector === undefined ||
    !guild.collectorFights.has(collector.id)
  ) {
    return state;
  }
  const collectorFights = new Map(guild.collectorFights);
  collectorFights.delete(collector.id);
  return setSocial(state, { guild: { ...guild, collectorFights } });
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
  now = 0,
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
          receivedAt: now,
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
      // El servidor manda un `gITM` nuevo antes de cada `gT`: la lista ya está al día.
      return reduceEvent(state, packet, now);
    case "guild.collectorAlert":
      return reduceAlert(state, packet, now);
    case "guild.openTab":
      return requestGuildTab(state, packet.tab);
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

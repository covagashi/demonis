import type { FamilyEntry } from "../entry";
import { fail, flag, int, nonEmpty, rest, splitExact } from "../fields";
import type { GuildEmblemWire } from "./actor";

/**
 * Familia `guild` (sprint 23 T5): gremio propio. Fuentes relativas a `02-game/src/` (1.8.102);
 * las líneas son las del informe `sprints/reports/sprint-23-t1.md` (tabla de formatos de gremio),
 * que manda sobre la tabla del sprint.
 *
 * Reglas de formato verificadas con las capturas `fixtures/golden/guild/*`:
 * - `gS` lleva fondo, color de fondo, símbolo, color de símbolo y derechos en **base 36**; en el
 *   resto de paquetes (`gIM`, `gJr`) los ids y los derechos van en decimal.
 * - `gIM-` no existe: salir o expulsar no refresca a los demás miembros (`SocketManager.java:2170-2178`).
 * - Las secciones sin captura con datos (`gIF`, `gIH`, `gITM`, `gITp`, `gITP`, `gT`) se parsean
 *   por el Java, no por una captura.
 */

/** Miembro de `gIM+` (11 campos). `id` es el id de personaje en decimal. */
export interface GuildMemberWire {
  id: number;
  name: string;
  level: number;
  gfx: number;
  rank: number;
  /** XP que ha dado al gremio. */
  xpGave: number;
  /** Porcentaje de su XP que da al gremio (0..90). */
  xpPercent: number;
  /** Derechos en decimal; `1` = líder, lo puede todo. */
  rights: number;
  online: boolean;
  alignment: number;
  /** Horas desde la última conexión (múltiplos de 24). */
  hoursSinceLastLogin: number;
}

/** Montura criando en un cercado del gremio (`gIF`, tríos `<modelo>,<nombre>,<dueño>`). */
export interface GuildFarmMountWire {
  /** Modelo (raza) de la montura (`Mount.getColor`). */
  model: number;
  name: string;
  /** Nombre del dueño; `Sin maestro` si no está conectado (`World.parseMPtoGuild`). */
  owner: string;
}

/** Cercado de `gIF`. `mounts` es el texto tal cual de las monturas criando (`""` si no hay). */
export interface GuildFarmWire {
  mapId: number;
  size: number;
  maxObjects: number;
  mounts: string;
  /** `mounts` troceado; el Kotlin no manda el sexo que lee el Flash (`Guild.as:300-346`). */
  herd: GuildFarmMountWire[];
}

/** Casa de `gIH`. `x`/`y` son las coordenadas del mapa de la casa. */
export interface GuildHouseWire {
  id: number;
  owner: string;
  x: number;
  y: number;
  /** Derechos de la casa para el gremio (`gIH`, quinto campo). */
  rights: number;
}

/** Recaudador de `gITM+`. Los ids de nombre y de mapa se decodifican de base 36. */
export interface GuildCollectorWire {
  id: number;
  nameId1: number;
  nameId2: number;
  placedBy: string;
  placedAt: number;
  lastHarvester: string;
  lastHarvestAt: number;
  nextHarvestAt: number;
  mapId: number;
  x: number;
  y: number;
  /** 0 recolecta, 1 en espera de combate, 2 en combate. */
  state: number;
  timer: number;
  timerInit: number;
  seats: number;
}

/** Atacante de `gITp+` (id de jugador decodificado de base 36). */
export interface GuildCollectorAttackerWire {
  id: number;
  name: string;
  level: number;
}

/** Defensor de `gITP+`. */
export interface GuildCollectorDefenderWire {
  id: number;
  name: string;
  gfx: number;
  level: number;
  colors: [number, number, number];
}

/** `gn`: abre el panel de creación de gremio. */
export interface GuildCreateOpenPacket {
  kind: "guild.createOpen";
}

/** `gV`: cierra el panel de creación (llega tras `gCK` y como eco de `gV`). */
export interface GuildCreateClosePacket {
  kind: "guild.createClose";
}

/** `gC<K|Ea|Ean|Eae>`: resultado de crear. */
export interface GuildCreateResultPacket {
  kind: "guild.createResult";
  result: "ok" | "hasGuild" | "nameTaken" | "emblemTaken";
}

/** `gS`: nombre, emblema y derechos propios. */
export interface GuildStatsPacket {
  kind: "guild.stats";
  name: string;
  emblem: GuildEmblemWire;
  /** Derechos propios; `1` = líder, lo puede todo. */
  rights: number;
}

/** `gIG`: nivel, XP y nota del gremio. `xp.max` es `null` en el nivel máximo (`-1`). */
export interface GuildInfoPacket {
  kind: "guild.info";
  haveTenMembers: boolean;
  level: number;
  xp: { min: number; cur: number; max: number | null };
  note: { date: number; author: string; text: string };
}

/** `gII`: anuncio del gremio. */
export interface GuildAnnouncePacket {
  kind: "guild.announce";
  date: number;
  author: string;
  text: string;
}

/** `gIM+`: lista completa de miembros. */
export interface GuildMembersPacket {
  kind: "guild.members";
  members: GuildMemberWire[];
}

/** `gIB`: mejoras (boosts) y hechizos del gremio. */
export interface GuildBoostsPacket {
  kind: "guild.boosts";
  /** Vida del recaudador, `100 * nivel` (`Guild.parseCollectorToGuild`; `GuildInfos.setBoosts` lo llama `nLP`). */
  base: number;
  /** Nivel del gremio, que el Flash muestra como bonus de daño del recaudador (`nBonusDamage`). */
  level: number;
  pods: number;
  prospecting: number;
  wisdom: number;
  collectorsMax: number;
  capital: number;
  spells: { id: number; level: number }[];
}

/** `gIF`: cercados del gremio. */
export interface GuildFarmsPacket {
  kind: "guild.farms";
  max: number;
  farms: GuildFarmWire[];
}

/** `gIH+`: casas del gremio. */
export interface GuildHousesPacket {
  kind: "guild.houses";
  houses: GuildHouseWire[];
}

/** `gITM+`: recaudadores. Sin gremio llega `+0;0;0` (todo a cero). */
export interface GuildCollectorsPacket {
  kind: "guild.collectors";
  current: number;
  max: number;
  cost: number;
  collectors: GuildCollectorWire[];
}

/** `gITp+`: atacantes de un recaudador en combate. */
export interface GuildCollectorAttackPacket {
  kind: "guild.collectorAttack";
  collectorId: number;
  attackers: GuildCollectorAttackerWire[];
}

/** `gITP+` (defensores) o `gITP-<recaudador>|<jugador>` (uno deja la defensa). */
export type GuildCollectorDefensePacket =
  | {
      kind: "guild.collectorDefense";
      op: "+";
      collectorId: number;
      defenders: GuildCollectorDefenderWire[];
    }
  | {
      kind: "guild.collectorDefense";
      op: "-";
      collectorId: number;
      playerId: number;
    };

/**
 * `gT<letra><resto>`: notificación de recaudador. `S` colocado y `R` retirado
 * (`<n1>,<n2>|<mapa>|<x>|<y>|<quién>`), `G` recolectado (`<n1>,<n2>|.|<x>|<y>|<quién>|<xp>;<objetos>`,
 * objetos `<plantilla>,<n>` separados por `;`). `nameIds`, `x`, `y` y `by` salen de esos campos
 * (`null` si no se pueden leer).
 */
export interface GuildCollectorEventPacket {
  kind: "guild.collectorEvent";
  type: string;
  fields: string[];
  nameIds: [number, number] | null;
  x: number | null;
  y: number | null;
  by: string | null;
  /** Solo en `G`: XP recogida y objetos. */
  harvest?: {
    xp: number;
    items: { templateId: number; quantity: number }[];
  };
}

/**
 * `gA<A|S|D><n1>,<n2>|<.|-1>|<x>|<y>`: recaudador atacado (`A`, al pasar a colocación,
 * `fight/Fight.java:1329`), superviviente (`S`) o muerto (`D`) al acabar la pelea
 * (`GAME_SEND_PERCO_INFOS_PACKET`). Lo recibe todo el gremio conectado.
 */
export interface GuildCollectorAlertPacket {
  kind: "guild.collectorAlert";
  result: "attacked" | "survived" | "died";
  nameIds: [number, number];
  x: number;
  y: number;
}

/**
 * `gUT` (casas) o `gUF` (cercados): un objeto pide abrir el gremio en esa pestaña
 * (`other/Action.java`, pociones de casa y de cercado de gremio; `Guild.as:875-900`).
 */
export interface GuildOpenTabPacket {
  kind: "guild.openTab";
  tab: "houses" | "farms";
}

/** `gJ` al invitador: `R` enviada, `Eu`, `Eo`, `Ea`, `Ed`, `Ec` y `Ka<nombre>`. */
export interface GuildInviteResultPacket {
  kind: "guild.inviteResult";
  result:
    | "sent"
    | "notFound"
    | "busy"
    | "hasGuild"
    | "noRight"
    | "refused"
    | "accepted";
  /** Nombre del invitado (`R` y `Ka`). */
  name?: string;
}

/** `gJr<idInvitador>|<nombreInvitador>|<nombreGremio>`: invitación recibida. */
export interface GuildInvitedPacket {
  kind: "guild.invited";
  fromId: number;
  fromName: string;
  guildName: string;
}

/** `gJKj`: te has unido (llega después de `gS`). */
export interface GuildJoinedPacket {
  kind: "guild.joined";
}

/**
 * `gK`: `gKK<expulsor>|<expulsado>` (al que expulsa; al salir uno mismo, `gKK<yo>|<yo>`),
 * `gKK<expulsor>` (al expulsado, `target: null`), `gKEa` (no es de tu gremio) y `gKEd` (sin
 * derecho).
 */
export type GuildKickPacket =
  | { kind: "guild.kick"; result: "kicked"; by: string; target: string | null }
  | { kind: "guild.kick"; result: "notMember" }
  | { kind: "guild.kick"; result: "noRight" };

export type GuildPacket =
  | GuildCreateOpenPacket
  | GuildCreateClosePacket
  | GuildCreateResultPacket
  | GuildStatsPacket
  | GuildInfoPacket
  | GuildAnnouncePacket
  | GuildMembersPacket
  | GuildBoostsPacket
  | GuildFarmsPacket
  | GuildHousesPacket
  | GuildCollectorsPacket
  | GuildCollectorAttackPacket
  | GuildCollectorDefensePacket
  | GuildCollectorEventPacket
  | GuildCollectorAlertPacket
  | GuildOpenTabPacket
  | GuildInviteResultPacket
  | GuildInvitedPacket
  | GuildJoinedPacket
  | GuildKickPacket;

/** Entero en base 36 con signo opcional (`Integer.toString(n, 36)`). */
function b36(text: string | undefined, what: string): number {
  if (text === undefined || !/^-?[0-9a-z]+$/i.test(text)) {
    return fail(`${what}: se esperaba base 36, llego ${JSON.stringify(text)}`);
  }
  const n = Number.parseInt(text, 36);
  if (!Number.isSafeInteger(n)) return fail(`${what}: fuera de rango`);
  return n;
}

function bare(line: string, prefix: string): void {
  if (line !== prefix) fail(`${prefix}: no debe llevar datos`);
}

// common/SocketManager.java:2152
function parseCreateOpen(line: string): GuildCreateOpenPacket {
  bare(line, "gn");
  return { kind: "guild.createOpen" };
}

// common/SocketManager.java:2164; game/GameClient.java:7840,8343
function parseCreateClose(line: string): GuildCreateClosePacket {
  bare(line, "gV");
  return { kind: "guild.createClose" };
}

// common/SocketManager.java:2158; game/GameClient.java:7757,7771,7813,7819,7839
function parseCreateResult(line: string): GuildCreateResultPacket {
  const code = rest(line, "gC");
  switch (code) {
    case "K":
      return { kind: "guild.createResult", result: "ok" };
    case "Ea":
      return { kind: "guild.createResult", result: "hasGuild" };
    case "Ean":
      return { kind: "guild.createResult", result: "nameTaken" };
    case "Eae":
      return { kind: "guild.createResult", result: "emblemTaken" };
    default:
      return fail(`gC: sufijo desconocido ${JSON.stringify(code)}`);
  }
}

// common/SocketManager.java:2200; guild/GuildMember.java:86
function parseStats(line: string): GuildStatsPacket {
  const f = splitExact(rest(line, "gS"), "|", 6, "gS");
  return {
    kind: "guild.stats",
    name: nonEmpty(f[0], "gS.name"),
    emblem: {
      background: b36(f[1], "gS.background"),
      backgroundColor: b36(f[2], "gS.backgroundColor"),
      symbol: b36(f[3], "gS.symbol"),
      symbolColor: b36(f[4], "gS.symbolColor"),
    },
    rights: b36(f[5], "gS.rights"),
  };
}

// common/SocketManager.java:2222; guild/Guild.java:183
function parseInfo(line: string): GuildInfoPacket {
  const f = rest(line, "gIG").split("|");
  if (f.length < 8) fail(`gIG: se esperaban 8 campos, llegaron ${f.length}`);
  const max = int(f[4], "gIG.xpMax");
  return {
    kind: "guild.info",
    haveTenMembers: flag(f[0], "gIG.haveTenMembers"),
    level: int(f[1], "gIG.level"),
    xp: {
      min: int(f[2], "gIG.xpMin"),
      cur: int(f[3], "gIG.xp"),
      max: max === -1 ? null : max,
    },
    note: {
      date: int(f[5], "gIG.noteDate"),
      author: f[6] ?? "",
      text: f.slice(7).join("|"),
    },
  };
}

// common/SocketManager.java:2234
function parseAnnounce(line: string): GuildAnnouncePacket {
  const f = rest(line, "gII").split("|");
  if (f.length < 3) fail(`gII: se esperaban 3 campos, llegaron ${f.length}`);
  return {
    kind: "guild.announce",
    date: int(f[0], "gII.date"),
    author: f[1] ?? "",
    text: f.slice(2).join("|"),
  };
}

// common/SocketManager.java:2170-2178; guild/Guild.java:294-316
function parseMembers(line: string): GuildMembersPacket {
  const body = rest(line, "gIM+");
  if (body === "") return { kind: "guild.members", members: [] };
  return {
    kind: "guild.members",
    members: body.split("|").map((entry, i) => {
      const f = splitExact(entry, ";", 11, `gIM+[${i}]`);
      return {
        id: int(f[0], "gIM.id"),
        name: nonEmpty(f[1], "gIM.name"),
        level: int(f[2], "gIM.level"),
        gfx: int(f[3], "gIM.gfx"),
        rank: int(f[4], "gIM.rank"),
        xpGave: int(f[5], "gIM.xpGave"),
        xpPercent: int(f[6], "gIM.xpPercent"),
        rights: int(f[7], "gIM.rights"),
        online: flag(f[8], "gIM.online"),
        alignment: int(f[9], "gIM.alignment"),
        hoursSinceLastLogin: int(f[10], "gIM.hours"),
      };
    }),
  };
}

// guild/Guild.java:285-288; common/SocketManager.java:2181; game/GameClient.java:8049
function parseBoosts(line: string): GuildBoostsPacket {
  const f = rest(line, "gIB").split("|");
  if (f.length < 7) {
    fail(`gIB: se esperaban 7 campos o más, llegaron ${f.length}`);
  }
  return {
    kind: "guild.boosts",
    base: int(f[0], "gIB.base"),
    level: int(f[1], "gIB.level"),
    pods: int(f[2], "gIB.pods"),
    prospecting: int(f[3], "gIB.prospecting"),
    wisdom: int(f[4], "gIB.wisdom"),
    collectorsMax: int(f[5], "gIB.collectorsMax"),
    capital: int(f[6], "gIB.capital"),
    spells: f
      .slice(7)
      .filter((p) => p !== "")
      .map((p, i) => {
        const [id, level] = splitExact(p, ";", 2, `gIB.spell[${i}]`);
        return {
          id: int(id, "gIB.spellId"),
          level: int(level, "gIB.spellLevel"),
        };
      }),
  };
}

// game/world/World.java:1960-1990; common/SocketManager.java:2350
function parseFarms(line: string): GuildFarmsPacket {
  const f = rest(line, "gIF").split("|");
  return {
    kind: "guild.farms",
    max: int(f[0], "gIF.max"),
    farms: f.slice(1).map((entry, i) => {
      const p = entry.split(";");
      if (p.length < 3) fail(`gIF[${i}]: se esperaban 3 campos o más`);
      const mounts = p.slice(3).join(";");
      const words = mounts === "" ? [] : mounts.split(",");
      const herd: GuildFarmMountWire[] = [];
      for (let k = 0; k + 2 < words.length; k += 3) {
        herd.push({
          model: int(words[k], "gIF.model"),
          name: words[k + 1] ?? "",
          owner: words[k + 2] ?? "",
        });
      }
      return {
        mapId: int(p[0], "gIF.mapId"),
        size: int(p[1], "gIF.size"),
        maxObjects: int(p[2], "gIF.maxObjects"),
        mounts,
        herd,
      };
    }),
  };
}

// game/world/HouseManager.java:195-229; common/SocketManager.java:2187
function parseHouses(line: string): GuildHousesPacket {
  const body = rest(line, "gIH+");
  if (body === "") return { kind: "guild.houses", houses: [] };
  return {
    kind: "guild.houses",
    houses: body.split("|").map((entry, i) => {
      const f = splitExact(entry, ";", 5, `gIH[${i}]`);
      const [x, y] = splitExact(f[2], ",", 2, "gIH.position");
      return {
        id: int(f[0], "gIH.id"),
        owner: f[1],
        x: int(x, "gIH.x"),
        y: int(y, "gIH.y"),
        rights: int(f[4], "gIH.rights"),
      };
    }),
  };
}

// entity/Collector.java:131-262; common/SocketManager.java:2355; game/GameClient.java:8064-8070
function parseCollectors(line: string): GuildCollectorsPacket {
  const parts = rest(line, "gITM+").split("|");
  const head = splitExact(parts[0] ?? "", ";", 3, "gITM.head");
  return {
    kind: "guild.collectors",
    current: int(head[0], "gITM.current"),
    max: int(head[1], "gITM.max"),
    cost: int(head[2], "gITM.cost"),
    collectors: parts.slice(1).map((entry, i) => {
      // Cada recaudador acaba en `;`, así que el último trozo queda vacío.
      const f = splitExact(entry, ";", 8, `gITM[${i}]`);
      if (f[7] !== "") fail(`gITM[${i}]: falta el ; final`);
      const names = splitExact(f[1], ",", 7, `gITM[${i}].names`);
      const where = splitExact(f[2], ",", 3, `gITM[${i}].map`);
      return {
        id: int(f[0], "gITM.id"),
        nameId1: b36(names[0], "gITM.nameId1"),
        nameId2: b36(names[1], "gITM.nameId2"),
        placedBy: names[2],
        placedAt: int(names[3], "gITM.placedAt"),
        lastHarvester: names[4],
        lastHarvestAt: int(names[5], "gITM.lastHarvestAt"),
        nextHarvestAt: int(names[6], "gITM.nextHarvestAt"),
        mapId: b36(where[0], "gITM.mapId"),
        x: int(where[1], "gITM.x"),
        y: int(where[2], "gITM.y"),
        state: int(f[3], "gITM.state"),
        timer: int(f[4], "gITM.timer"),
        timerInit: int(f[5], "gITM.timerInit"),
        seats: int(f[6], "gITM.seats"),
      };
    }),
  };
}

// entity/Collector.java:266-296; common/SocketManager.java:2361
function parseCollectorAttack(line: string): GuildCollectorAttackPacket {
  const parts = rest(line, "gITp+").split("|");
  return {
    kind: "guild.collectorAttack",
    collectorId: int(parts[0], "gITp.id"),
    attackers: parts.slice(1).map((entry, i) => {
      const f = splitExact(entry, ";", 5, `gITp[${i}]`);
      if (f[4] !== "") fail(`gITp[${i}]: falta el ; final`);
      return {
        id: b36(f[0], "gITp.playerId"),
        name: nonEmpty(f[1], "gITp.name"),
        level: int(f[2], "gITp.level"),
      };
    }),
  };
}

// entity/Collector.java:272-310; game/fight/Fight.java:1329; game/GameClient.java:8331; common/SocketManager.java:2367
function parseCollectorDefense(line: string): GuildCollectorDefensePacket {
  const sign = line.charAt(4);
  const parts = line.slice(5).split("|");
  if (sign === "-") {
    return {
      kind: "guild.collectorDefense",
      op: "-",
      collectorId: int(parts[0], "gITP.id"),
      playerId: b36(parts[1], "gITP.playerId"),
    };
  }
  if (sign !== "+") return fail("gITP: se esperaba + o -");
  return {
    kind: "guild.collectorDefense",
    op: "+",
    collectorId: int(parts[0], "gITP.id"),
    defenders: parts.slice(1).map((entry, i) => {
      const f = splitExact(entry, ";", 8, `gITP[${i}]`);
      if (f[7] !== "") fail(`gITP[${i}]: falta el ; final`);
      return {
        id: b36(f[0], "gITP.playerId"),
        name: nonEmpty(f[1], "gITP.name"),
        gfx: int(f[2], "gITP.gfx"),
        level: int(f[3], "gITP.level"),
        colors: [
          b36(f[4], "gITP.color1"),
          b36(f[5], "gITP.color2"),
          b36(f[6], "gITP.color3"),
        ],
      };
    }),
  };
}

/** `<n1>,<n2>` en base 36 (`Collector.getFullName`), o `null`. */
function nameIdsOf(text: string | undefined): [number, number] | null {
  const m = /^(-?[0-9a-z]+),(-?[0-9a-z]+)$/i.exec(text ?? "");
  if (m === null) return null;
  return [Number.parseInt(m[1] ?? "", 36), Number.parseInt(m[2] ?? "", 36)];
}

function optInt(text: string | undefined): number | null {
  return text !== undefined && /^-?\d+$/.test(text) ? Number(text) : null;
}

// common/SocketManager.java:2398; game/GameClient.java:7892,8006; client/Player.java (DialogTimer)
function parseCollectorEvent(line: string): GuildCollectorEventPacket {
  const body = rest(line, "gT");
  if (body.length < 1) fail("gT: falta el tipo");
  const type = body.charAt(0);
  const fields = body.slice(1).split("|");
  const packet: GuildCollectorEventPacket = {
    kind: "guild.collectorEvent",
    type,
    fields,
    nameIds: nameIdsOf(fields[0]),
    x: optInt(fields[2]),
    y: optInt(fields[3]),
    by: fields[4] ?? null,
  };
  if (type === "G") {
    // `<xp>;<plantilla>,<n>;...`; una variante del Kotlin pega los objetos sin `;` tras la XP.
    const loot = (fields[5] ?? "").split(";").filter((p) => p !== "");
    const xp = optInt(loot[0]) ?? 0;
    const items = loot.slice(1).flatMap((p) => {
      const [tpl, n] = p.split(",");
      const templateId = optInt(tpl);
      const quantity = optInt(n);
      return templateId === null || quantity === null
        ? []
        : [{ templateId, quantity }];
    });
    packet.harvest = { xp, items };
  }
  return packet;
}

const ALERTS: Readonly<
  Record<string, GuildCollectorAlertPacket["result"] | undefined>
> = { A: "attacked", S: "survived", D: "died" };

// fight/Fight.java:1329 (`A`); common/SocketManager.java (GAME_SEND_PERCO_INFOS_PACKET, `S`/`D`)
function parseCollectorAlert(line: string): GuildCollectorAlertPacket {
  const body = rest(line, "gA");
  const result = ALERTS[body.charAt(0)];
  if (result === undefined) return fail("gA: tipo desconocido");
  const f = splitExact(body.slice(1), "|", 4, "gA");
  const nameIds = nameIdsOf(f[0]);
  if (nameIds === null) return fail("gA: nombre del recaudador ilegible");
  return {
    kind: "guild.collectorAlert",
    result,
    nameIds,
    x: int(f[2], "gA.x"),
    y: int(f[3], "gA.y"),
  };
}

// other/Action.java (GAME_SEND_GUILDHOUSE_PACKET `gUT`, GAME_SEND_GUILDENCLO_PACKET `gUF`)
function parseOpenTab(line: string): GuildOpenTabPacket {
  const code = rest(line, "gU");
  if (code === "T") return { kind: "guild.openTab", tab: "houses" };
  if (code === "F") return { kind: "guild.openTab", tab: "farms" };
  return fail(`gU: pestaña desconocida ${JSON.stringify(code)}`);
}

// common/SocketManager.java:2205; game/GameClient.java:8080-8148
function parseInviteResult(line: string): GuildInviteResultPacket {
  const body = rest(line, "gJ");
  switch (body.charAt(0)) {
    case "R":
      return {
        kind: "guild.inviteResult",
        result: "sent",
        name: nonEmpty(body.slice(1), "gJR.name"),
      };
    case "K":
      if (body.charAt(1) !== "a") return fail("gJK: se esperaba Ka o Kj");
      return {
        kind: "guild.inviteResult",
        result: "accepted",
        name: nonEmpty(body.slice(2), "gJKa.name"),
      };
    case "E": {
      const code = body.slice(1);
      const map: Record<string, GuildInviteResultPacket["result"]> = {
        u: "notFound",
        o: "busy",
        a: "hasGuild",
        d: "noRight",
        c: "refused",
      };
      const result = map[code];
      if (result === undefined) return fail(`gJE: codigo desconocido ${code}`);
      return { kind: "guild.inviteResult", result };
    }
    default:
      return fail("gJ: sufijo desconocido");
  }
}

// game/GameClient.java:8115
function parseInvited(line: string): GuildInvitedPacket {
  const f = splitExact(rest(line, "gJr"), "|", 3, "gJr");
  return {
    kind: "guild.invited",
    fromId: int(f[0], "gJr.fromId"),
    fromName: nonEmpty(f[1], "gJr.fromName"),
    guildName: nonEmpty(f[2], "gJr.guildName"),
  };
}

// game/GameClient.java:8144
function parseJoined(line: string): GuildJoinedPacket {
  bare(line, "gJKj");
  return { kind: "guild.joined" };
}

// common/SocketManager.java:2216; game/GameClient.java:8150-8221 (Ea :8159, Ed :8165, K :8178,8181,8199)
function parseKick(line: string): GuildKickPacket {
  const body = rest(line, "gK");
  if (body === "Ea") return { kind: "guild.kick", result: "notMember" };
  if (body === "Ed") return { kind: "guild.kick", result: "noRight" };
  if (body.charAt(0) !== "K") return fail("gK: sufijo desconocido");
  const f = body.slice(1).split("|");
  if (f.length > 2) fail("gKK: demasiados campos");
  return {
    kind: "guild.kick",
    result: "kicked",
    by: nonEmpty(f[0], "gKK.by"),
    target: f[1] === undefined ? null : nonEmpty(f[1], "gKK.target"),
  };
}

/** Entradas de la familia. */
export const GUILD_ENTRIES: readonly FamilyEntry<GuildPacket>[] = [
  {
    prefix: "gn",
    kind: "guild.createOpen",
    source: "common/SocketManager.java:2152; kernel/CommandAdmin.java:3422",
    parse: parseCreateOpen,
  },
  {
    prefix: "gV",
    kind: "guild.createClose",
    source: "common/SocketManager.java:2164; game/GameClient.java:7840,8343",
    parse: parseCreateClose,
  },
  {
    prefix: "gC",
    kind: "guild.createResult",
    source: "common/SocketManager.java:2158; game/GameClient.java:7757-7839",
    parse: parseCreateResult,
  },
  {
    prefix: "gS",
    kind: "guild.stats",
    source: "common/SocketManager.java:2200; guild/GuildMember.java:86",
    parse: parseStats,
  },
  {
    prefix: "gIG",
    kind: "guild.info",
    source: "common/SocketManager.java:2222; guild/Guild.java:183",
    parse: parseInfo,
  },
  {
    prefix: "gII",
    kind: "guild.announce",
    source: "common/SocketManager.java:2234",
    parse: parseAnnounce,
  },
  {
    prefix: "gIM+",
    kind: "guild.members",
    source: "common/SocketManager.java:2170; guild/Guild.java:294-312",
    parse: parseMembers,
  },
  {
    prefix: "gIB",
    kind: "guild.boosts",
    source:
      "guild/Guild.java:285-288; common/SocketManager.java:2181; game/GameClient.java:8049",
    parse: parseBoosts,
  },
  {
    prefix: "gIF",
    kind: "guild.farms",
    source: "game/world/World.java:1960-1990; common/SocketManager.java:2350",
    parse: parseFarms,
  },
  {
    prefix: "gIH+",
    kind: "guild.houses",
    source:
      "game/world/HouseManager.java:195-229; common/SocketManager.java:2187",
    parse: parseHouses,
  },
  {
    prefix: "gITM+",
    kind: "guild.collectors",
    source:
      "entity/Collector.java:131-262; common/SocketManager.java:2355; game/GameClient.java:8064-8070",
    parse: parseCollectors,
  },
  {
    prefix: "gITp+",
    kind: "guild.collectorAttack",
    source: "entity/Collector.java:266-296; common/SocketManager.java:2361",
    parse: parseCollectorAttack,
  },
  {
    prefix: "gITP",
    kind: "guild.collectorDefense",
    source:
      "entity/Collector.java:272-310; game/fight/Fight.java:1329; game/GameClient.java:8331; common/SocketManager.java:2367",
    parse: parseCollectorDefense,
  },
  {
    prefix: "gT",
    kind: "guild.collectorEvent",
    source: "common/SocketManager.java:2398; game/GameClient.java:7892,8006",
    parse: parseCollectorEvent,
  },
  {
    prefix: "gA",
    kind: "guild.collectorAlert",
    source:
      "fight/Fight.java:1329; common/SocketManager.java (GAME_SEND_PERCO_INFOS_PACKET)",
    parse: parseCollectorAlert,
  },
  {
    prefix: "gU",
    kind: "guild.openTab",
    source:
      "common/SocketManager.java (GAME_SEND_GUILDHOUSE_PACKET, GAME_SEND_GUILDENCLO_PACKET); other/Action.java",
    parse: parseOpenTab,
  },
  {
    prefix: "gJR",
    kind: "guild.inviteResult",
    source: "common/SocketManager.java:2205; game/GameClient.java:8113",
    parse: parseInviteResult,
  },
  {
    prefix: "gJE",
    kind: "guild.inviteResult",
    source: "common/SocketManager.java:2205; game/GameClient.java:8085-8124",
    parse: parseInviteResult,
  },
  {
    prefix: "gJKa",
    kind: "guild.inviteResult",
    source: "common/SocketManager.java:2205; game/GameClient.java:8142",
    parse: parseInviteResult,
  },
  {
    prefix: "gJr",
    kind: "guild.invited",
    source: "game/GameClient.java:8115",
    parse: parseInvited,
  },
  {
    prefix: "gJKj",
    kind: "guild.joined",
    source: "game/GameClient.java:8144",
    parse: parseJoined,
  },
  {
    prefix: "gK",
    kind: "guild.kick",
    source: "common/SocketManager.java:2216; game/GameClient.java:8150-8221",
    parse: parseKick,
  },
];

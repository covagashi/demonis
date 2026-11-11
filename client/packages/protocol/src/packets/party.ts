import type { FamilyEntry } from "../entry";
import { fail, int, nonEmpty, rest, splitExact } from "../fields";

/**
 * Familia `party` (sprint 20 T4, nombres del sprint 23): grupo de jugadores. Fuentes relativas a
 * `02-game/src/`.
 */

/** Miembro de `PM`; colores en decimal (`-1` = sin color), a diferencia de `ASK`/`ALK`. */
export interface PartyMemberWire {
  id: number;
  name: string;
  gfx: number;
  colors: [number, number, number];
  /** Campo de accesorios tal cual (`,,,,`). */
  accessories: string;
  hp: { cur: number; max: number };
  level: number;
  initiative: number;
  prospection: number;
}

/** `PIK<invitador>|<invitado>` (a los dos). */
export interface PartyInvitePacket {
  kind: "party.invite";
  from: string;
  to: string;
}

/** `PIE<c><nombre>`: `n` no existe, `a` ya en grupo, `f` grupo lleno. */
export interface PartyInviteErrorPacket {
  kind: "party.inviteError";
  code: string;
  name: string;
}

/** `PCK<nombreJefe>`: el personaje entra en un grupo. */
export interface PartyCreatePacket {
  kind: "party.create";
  leaderName: string;
}

/** `PL<idJefe>`. */
export interface PartyLeaderPacket {
  kind: "party.leader";
  leaderId: number;
}

/** `PM+<m>|<m>...` y `PM~<m>` (altas y cambios) o `PM-<id>` (baja). */
export type PartyMembersPacket =
  | { kind: "party.members"; op: "+" | "~"; members: PartyMemberWire[] }
  | { kind: "party.members"; op: "-"; ids: number[] };

/** `PR`: invitación rechazada (también llega al invitador). */
export interface PartyRefusedPacket {
  kind: "party.refused";
}

/** `PV` (el personaje sale) o `PV<idQuienExpulsa>` (lo expulsan). */
export interface PartyLeavePacket {
  kind: "party.leave";
  kickerId: number | null;
}

/** `PF+<id>` (sigo a ese miembro) o `PF-` (dejo de seguir; sin id). */
export type PartyFollowPacket =
  | { kind: "party.follow"; on: true; targetId: number }
  | { kind: "party.follow"; on: false };

/** Posición de un miembro en `IH`: `<x>;<y>;<mapa>;2;<id>;<nombre>`. */
export interface PartyLocationWire {
  x: number;
  y: number;
  mapId: number;
  id: number;
  name: string;
}

/** `IH<loc>|<loc>...` (respuesta a `PW`); `IH` vacío borra las posiciones. */
export interface InfoHighlightPacket {
  kind: "info.highlight";
  locations: PartyLocationWire[];
}

/**
 * `IH<x>;<y>|<x>;<y>...`: banderas de fénix que el servidor manda al fantasma al morir
 * (`client/Player.java:6311`, `kernel/Constant.java:28` `ALL_PHOENIX`). Mismo prefijo que el `IH`
 * del grupo, pero sin mapa, tipo, id ni nombre; el Flash lo lee con el mismo manejador
 * (`Infos.onInfoCoordinatespHighlight`) y, al faltar `type`, pinta la bandera roja de «otros».
 */
export interface InfoPhoenixPacket {
  kind: "info.phoenix";
  flags: { x: number; y: number }[];
}

export type PartyPacket =
  | PartyFollowPacket
  | InfoHighlightPacket
  | InfoPhoenixPacket
  | PartyInvitePacket
  | PartyInviteErrorPacket
  | PartyCreatePacket
  | PartyLeaderPacket
  | PartyMembersPacket
  | PartyRefusedPacket
  | PartyLeavePacket;

// common/SocketManager.java:1675-1680
function parseInvite(line: string): PartyInvitePacket {
  const [from, to] = splitExact(rest(line, "PIK"), "|", 2, "PIK");
  return {
    kind: "party.invite",
    from: nonEmpty(from, "PIK.from"),
    to: nonEmpty(to, "PIK.to"),
  };
}

// common/SocketManager.java:1669-1673; game/GameClient.java:9590-9622
function parseInviteError(line: string): PartyInviteErrorPacket {
  const body = rest(line, "PIE");
  if (body.length < 1) fail("PIE: falta el codigo");
  return {
    kind: "party.inviteError",
    code: body.charAt(0),
    name: body.slice(1),
  };
}

// common/SocketManager.java:1682-1687
function parseCreate(line: string): PartyCreatePacket {
  return {
    kind: "party.create",
    leaderName: nonEmpty(rest(line, "PCK"), "PCK.leaderName"),
  };
}

// common/SocketManager.java:1689-1694
function parseLeader(line: string): PartyLeaderPacket {
  return { kind: "party.leader", leaderId: int(rest(line, "PL"), "PL.id") };
}

// client/Player.java:4078-4100 (parseToPM)
function parseMember(text: string, what: string): PartyMemberWire {
  const f = text.split(";");
  if (f.length !== 12) {
    fail(`${what}: se esperaban 12 campos, llegaron ${f.length}`);
  }
  const [cur, max] = splitExact(f[7] ?? "", ",", 2, `${what}.hp`);
  return {
    id: int(f[0], `${what}.id`),
    name: nonEmpty(f[1], `${what}.name`),
    gfx: int(f[2], `${what}.gfx`),
    colors: [
      int(f[3], `${what}.color1`),
      int(f[4], `${what}.color2`),
      int(f[5], `${what}.color3`),
    ],
    accessories: f[6] ?? "",
    hp: { cur: int(cur, `${what}.hp.cur`), max: int(max, `${what}.hp.max`) },
    level: int(f[8], `${what}.level`),
    initiative: int(f[9], `${what}.initiative`),
    prospection: int(f[10], `${what}.prospection`),
  };
}

// common/SocketManager.java:1706-1743
function parseMembers(line: string): PartyMembersPacket {
  const body = rest(line, "PM");
  const op = body.charAt(0);
  const data = body.slice(1);
  if (op === "-") {
    return { kind: "party.members", op, ids: [int(data, "PM-.id")] };
  }
  if (op !== "+" && op !== "~") fail(`PM: operacion invalida ${op}`);
  return {
    kind: "party.members",
    op,
    members: data.split("|").map((m, i) => parseMember(m, `PM[${i}]`)),
  };
}

// common/SocketManager.java:1696-1706; game/GameClient.java:9636-9665
function parseLeave(line: string): PartyLeavePacket {
  const body = rest(line, "PV");
  return {
    kind: "party.leave",
    kickerId: body === "" ? null : int(body, "PV.id"),
  };
}

// common/SocketManager.java:1696-1699
function parseRefused(line: string): PartyRefusedPacket {
  if (line !== "PR") fail("PR: no debe llevar datos");
  return { kind: "party.refused" };
}

// common/SocketManager.java:2498-2501 (GAME_SEND_PF); game/GameClient.java:9588-9621
function parseFollow(line: string): PartyFollowPacket {
  const body = rest(line, "PF");
  if (body === "-") return { kind: "party.follow", on: false };
  if (body.charAt(0) !== "+") fail(`PF: operacion invalida ${body}`);
  return {
    kind: "party.follow",
    on: true,
    targetId: int(body.slice(1), "PF+.id"),
  };
}

// common/SocketManager.java:2373-2377 (GAME_SEND_IH_PACKET); game/GameClient.java:9744-9760
// El campo 4 vale siempre `2` (el servidor lo escribe fijo) y no se guarda.
// Variante del fantasma: `IH` + `ALL_PHOENIX` (client/Player.java:6311), entradas `<x>;<y>`.
function parseHighlight(line: string): InfoHighlightPacket | InfoPhoenixPacket {
  const body = rest(line, "IH");
  if (body === "") return { kind: "info.highlight", locations: [] };
  const entries = body.split("|");
  if (entries.every((entry) => entry.split(";").length === 2)) {
    return {
      kind: "info.phoenix",
      flags: entries.map((entry, i) => {
        const f = entry.split(";");
        return { x: int(f[0], `IH[${i}].x`), y: int(f[1], `IH[${i}].y`) };
      }),
    };
  }
  return {
    kind: "info.highlight",
    locations: body.split("|").map((entry, i) => {
      const f = entry.split(";");
      if (f.length !== 6) {
        fail(`IH[${i}]: se esperaban 6 campos, llegaron ${f.length}`);
      }
      return {
        x: int(f[0], `IH[${i}].x`),
        y: int(f[1], `IH[${i}].y`),
        mapId: int(f[2], `IH[${i}].mapId`),
        id: int(f[4], `IH[${i}].id`),
        name: nonEmpty(f[5], `IH[${i}].name`),
      };
    }),
  };
}

/** Entradas de la familia (`PIK`, `PIE`, `PCK`, `PL`, `PM`, `PR`, `PV`, `PF`, `IH`). */
export const PARTY_ENTRIES: readonly FamilyEntry<PartyPacket>[] = [
  {
    prefix: "PIK",
    kind: "party.invite",
    source: "common/SocketManager.java:1675-1680",
    parse: parseInvite,
  },
  {
    prefix: "PIE",
    kind: "party.inviteError",
    source:
      "common/SocketManager.java:1669-1673; game/GameClient.java:9590-9622",
    parse: parseInviteError,
  },
  {
    prefix: "PCK",
    kind: "party.create",
    source: "common/SocketManager.java:1682-1687",
    parse: parseCreate,
  },
  {
    prefix: "PL",
    kind: "party.leader",
    source: "common/SocketManager.java:1689-1694",
    parse: parseLeader,
  },
  {
    prefix: "PM",
    kind: "party.members",
    source: "common/SocketManager.java:1706-1743; client/Player.java:4078-4100",
    parse: parseMembers,
  },
  {
    prefix: "PR",
    kind: "party.refused",
    source:
      "common/SocketManager.java:1696-1699; game/GameClient.java:9480-9509",
    parse: parseRefused,
  },
  {
    prefix: "PV",
    kind: "party.leave",
    source:
      "common/SocketManager.java:1701-1704; game/GameClient.java:9636-9665",
    parse: parseLeave,
  },
  {
    prefix: "PF",
    kind: "party.follow",
    source:
      "common/SocketManager.java:2498-2501; game/GameClient.java:9588-9621",
    parse: parseFollow,
  },
  {
    prefix: "IH",
    kind: "info.highlight",
    also: ["info.phoenix"],
    source:
      "common/SocketManager.java:2373-2377; game/GameClient.java:9723,9740,9744-9760; client/Player.java:6311,6328; kernel/Constant.java:28",
    parse: parseHighlight,
  },
];

import type { FamilyEntry } from "../entry";
import { color, fail, int, rest, splitAtLeast, splitExact } from "../fields";
import type { ColorsWire } from "./actor";

/**
 * Cambio de control en pelea (sprint 17): `AI`, `Aa`, `AB`, `SC`, `SLA`, `SLo` y `XC`. T1 fija los
 * tipos; T2 escribe los parsers y llena `CONTROL_ENTRIES`. Formatos: `sprints/sprint-17-combate-nucleo.md`,
 * «Cambio de control»; lectura del cliente en `dofus/aks/DataProcessor.as:225-236` y
 * `dofus/aks/Spells.as:41-90,164-185`. Fuentes relativas a `02-game/src/`.
 */

/**
 * `AI<id>` y `Aa<id>`: el cliente pasa a jugar la entidad `id` (`Player.ID = id`); los dos hacen lo
 * mismo (`common/SocketManager.java:2950-2953,3037-3040`).
 */
export interface AccountPlayedIdPacket {
  kind: "account.playedId";
  id: number;
  source: "AI" | "Aa";
}

/**
 * `AB<id>|<nombre>|<nivel>|<clase>|<sexo>|<gfx>|<c1>|<c2>|<c3>|<objetos>` (colores hex o `-1`;
 * `SocketManager.java:3067-3090`). El Flash lo ignora; aquí se guarda para la UI. `items` va sin
 * interpretar.
 */
export interface AccountLeaderInfoPacket {
  kind: "account.leaderInfo";
  id: number;
  name: string;
  level: number;
  classId: number;
  sex: number;
  gfx: number;
  colors: ColorsWire;
  items: string;
}

/**
 * `SC` vacío (Demonis, `fight/Fight.java:1978`) o `SC<hechizo>;<turnos>` (`dofus/aks/Spells.as:164-185`).
 * Vacío: los dos campos `null` y el reducer no hace nada.
 */
export interface SpellCooldownPacket {
  kind: "spell.cooldown";
  spellId: number | null;
  turns: number | null;
}

/**
 * `SLA<idLuchador>,<hechizo>,<celda>,<enfriamiento>` (`SocketManager.java:3006-3015,3023-3032`). El
 * Flash solo lo aplica si son 4 campos, `fighterId == Player.ID` y `cooldown >= 0`
 * (`Spells.as:41-52`); el filtro por id lo hace el reducer, el resto el parser (`malformed`).
 */
export interface SpellLaunchedCooldownPacket {
  kind: "spell.launchedCooldown";
  fighterId: number;
  spellId: number;
  cell: number;
  cooldown: number;
}

/**
 * `SLo+` / `SLo-`: `Basics.canUseSeeAllSpell` (`client/Player.java:2155`; `Spells.as:88-91`). Solo se
 * registra (el reducer no lo guarda en el sprint 17).
 */
export interface SpellOptionPacket {
  kind: "spell.option";
  canSeeAll: boolean;
}

/**
 * `XC<invocaciones>,<máximo>|<id>;<id>;...` de Demonis: invocaciones controlables
 * (`SocketManager.java:3127-3140`). Lista vacía si no hay ids.
 */
export interface DemonisControllableSummonsPacket {
  kind: "demonis.controllableSummons";
  count: number;
  max: number;
  ids: readonly number[];
}

export type ControlPacket =
  | AccountPlayedIdPacket
  | AccountLeaderInfoPacket
  | SpellCooldownPacket
  | SpellLaunchedCooldownPacket
  | SpellOptionPacket
  | DemonisControllableSummonsPacket;

// common/SocketManager.java:2950-2953 (`AI`), :3037-3040 (`Aa`)
function parsePlayedId(prefix: "AI" | "Aa") {
  return (line: string): AccountPlayedIdPacket => ({
    kind: "account.playedId",
    id: int(rest(line, prefix), `${prefix}.id`),
    source: prefix,
  });
}

// common/SocketManager.java:3067-3090 (`SEND_AB_LEADER_OPTI`)
function parseLeaderInfo(line: string): AccountLeaderInfoPacket {
  const [id, name, level, classId, sex, gfx, c1, c2, c3, ...items] =
    splitAtLeast(rest(line, "AB"), "|", 10, "AB");
  const wire = (text: string, what: string): number | null => {
    const value = color(text, what);
    return value === -1 ? null : value;
  };
  return {
    kind: "account.leaderInfo",
    id: int(id, "AB.id"),
    name,
    level: int(level, "AB.level"),
    classId: int(classId, "AB.classId"),
    sex: int(sex, "AB.sex"),
    gfx: int(gfx, "AB.gfx"),
    colors: [
      wire(c1, "AB.color1"),
      wire(c2, "AB.color2"),
      wire(c3, "AB.color3"),
    ],
    items: items.join("|"),
  };
}

// fight/Fight.java:1977,1998,2044 (`SC` vacío); dofus/aks/Spells.as:164-185 (`SC<hechizo>;<turnos>`)
function parseSpellCooldown(line: string): SpellCooldownPacket {
  const body = rest(line, "SC");
  if (body === "") {
    return { kind: "spell.cooldown", spellId: null, turns: null };
  }
  const [spell, turns] = splitExact(body, ";", 2, "SC");
  return {
    kind: "spell.cooldown",
    spellId: int(spell, "SC.spellId"),
    turns: int(turns, "SC.turns"),
  };
}

// common/SocketManager.java:3006-3015 (invocación), :3023-3032 (líder); dofus/aks/Spells.as:41-52
function parseLaunchedCooldown(line: string): SpellLaunchedCooldownPacket {
  const [fighter, spell, cell, cooldown] = splitExact(
    rest(line, "SLA"),
    ",",
    4,
    "SLA",
  );
  const cd = int(cooldown, "SLA.cooldown");
  if (cd < 0) fail(`SLA.cooldown: se esperaba >= 0, llego ${cd}`);
  return {
    kind: "spell.launchedCooldown",
    fighterId: int(fighter, "SLA.fighterId"),
    spellId: int(spell, "SLA.spellId"),
    cell: int(cell, "SLA.cell"),
    cooldown: cd,
  };
}

// client/Player.java:2155 (`SLo-`); dofus/aks/Spells.as:88-91
function parseSpellOption(line: string): SpellOptionPacket {
  const sign = rest(line, "SLo");
  if (sign === "+") return { kind: "spell.option", canSeeAll: true };
  if (sign === "-") return { kind: "spell.option", canSeeAll: false };
  return fail(`SLo: se esperaba + o -, llego ${JSON.stringify(sign)}`);
}

// common/SocketManager.java:3127-3140 (`GAME_SEND_XC_PACKET`)
function parseControllableSummons(
  line: string,
): DemonisControllableSummonsPacket {
  const [head, list] = splitExact(rest(line, "XC"), "|", 2, "XC");
  const [count, max] = splitExact(head, ",", 2, "XC.head");
  const ids: number[] = [];
  for (const part of list.split(";")) {
    if (part !== "") ids.push(int(part, "XC.id"));
  }
  return {
    kind: "demonis.controllableSummons",
    count: int(count, "XC.count"),
    max: int(max, "XC.max"),
    ids,
  };
}

/** Entradas de la familia (`SLA` y `SLo` ganan a `SL` por prefijo más largo). */
export const CONTROL_ENTRIES: readonly FamilyEntry<ControlPacket>[] = [
  {
    prefix: "AI",
    kind: "account.playedId",
    source: "common/SocketManager.java:2950-2953",
    parse: parsePlayedId("AI"),
  },
  {
    prefix: "Aa",
    kind: "account.playedId",
    source: "common/SocketManager.java:3037-3040",
    parse: parsePlayedId("Aa"),
  },
  {
    prefix: "AB",
    kind: "account.leaderInfo",
    source: "common/SocketManager.java:3067-3090",
    parse: parseLeaderInfo,
  },
  {
    prefix: "SC",
    kind: "spell.cooldown",
    source: "fight/Fight.java:1977,1998,2044",
    parse: parseSpellCooldown,
  },
  {
    prefix: "SLA",
    kind: "spell.launchedCooldown",
    source: "common/SocketManager.java:3006-3015,3023-3032",
    parse: parseLaunchedCooldown,
  },
  {
    prefix: "SLo",
    kind: "spell.option",
    source: "client/Player.java:2155",
    parse: parseSpellOption,
  },
  {
    prefix: "XC",
    kind: "demonis.controllableSummons",
    source: "common/SocketManager.java:3127-3140",
    parse: parseControllableSummons,
  },
];

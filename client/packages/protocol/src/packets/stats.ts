import type { FamilyEntry } from "../entry";
import { at, fail, flag, int, rest, splitExact, type Tuple } from "../fields";

/**
 * Familia `stats`. Fuente: `02-game/src/client/Player.java:2877-2925`
 * (`stringStatsComplemento` y `stringStats`). Formato exacto: sprints/sprint-02-protocolo-base.md, T6.
 */

/**
 * Orden de los 42 bloques `<base>,<equipo>,<dones>,<buff>,<total>` (trozos 9..50 de `As`),
 * copiado de `client/Player.java:2912-2913`.
 */
export const STATS_EFFECT_ORDER = [
  111, 128, 118, 125, 124, 123, 119, 126, 117, 182, 112, 142, 165, 138, 178,
  225, 226, 220, 115, 122, 160, 161, 244, 214, 264, 254, 240, 210, 260, 250,
  241, 211, 261, 251, 242, 212, 262, 252, 243, 213, 263, 253,
] as const;

/** Un bloque de característica. */
export interface StatBlock {
  base: number;
  equipment: number;
  gifts: number;
  buff: number;
  total: number;
}

/**
 * `As<xp>,<xpMin>,<xpMax>|<kamas>|<capital>|<puntosHechizo>|<alin>~<alinMostrada>,<nivelAlin>,<grado>,<honor>,<deshonor>,<alas>|<pdv>,<pdvMax>|<energía>,10000|<iniciativa>|<prospección>|`
 * + 42 bloques terminados en `|`. Partido por `|` tras `As` da 52 trozos (el último vacío).
 * Menos de 51 trozos: malformed; más: se ignoran los sobrantes.
 */
export interface StatsFullPacket {
  kind: "stats.full";
  xp: { current: number; min: number; max: number };
  kamas: number;
  capital: number;
  spellPoints: number;
  alignment: {
    id: number;
    displayedId: number;
    level: number;
    grade: number;
    honor: number;
    dishonor: number;
    wings: boolean;
  };
  hp: { current: number; max: number };
  energy: { current: number; max: number };
  initiative: number;
  prospecting: number;
  /** Las 42 claves de `STATS_EFFECT_ORDER`, como objeto plano. */
  stats: Record<number, StatBlock>;
}

/** `AN<nivel>`: el personaje sube de nivel (`common/SocketManager.java:1575-1578`). */
export interface StatsLevelUpPacket {
  kind: "stats.levelUp";
  level: number;
}

export type StatsPacket = StatsFullPacket | StatsLevelUpPacket;

function intTuple<N extends number>(
  text: string | undefined,
  n: N,
  what: string,
): Tuple<number, N> {
  if (text === undefined) fail(`${what}: falta el campo`);
  const parts: string[] = splitExact(text, ",", n, what);
  return parts.map((p, i) => int(p, `${what}[${i}]`)) as Tuple<number, N>;
}

// client/Player.java:2877-2925 (stringStatsComplemento y stringStats)
function parseStats(line: string): StatsFullPacket {
  const f = rest(line, "As").split("|");
  if (f.length < 51) {
    fail(`As: se esperaban al menos 51 trozos, llegaron ${f.length}`);
  }
  const [current, min, max] = intTuple(f[0], 3, "As.xp");
  const alignment = splitExact(at(f, 4, "As"), "~", 2, "As.alignment");
  const [displayedId, level, grade, honor, dishonor, wings] = splitExact(
    alignment[1],
    ",",
    6,
    "As.alignment.detail",
  );
  const [hpCurrent, hpMax] = intTuple(f[5], 2, "As.hp");
  const [energyCurrent, energyMax] = intTuple(f[6], 2, "As.energy");
  const stats: Record<number, StatBlock> = {};
  STATS_EFFECT_ORDER.forEach((effectId, i) => {
    const what = `As.stats[${effectId}]`;
    const [base, equipment, gifts, buff, total] = intTuple(f[9 + i], 5, what);
    stats[effectId] = { base, equipment, gifts, buff, total };
  });
  return {
    kind: "stats.full",
    xp: { current, min, max },
    kamas: int(f[1], "As.kamas"),
    capital: int(f[2], "As.capital"),
    spellPoints: int(f[3], "As.spellPoints"),
    alignment: {
      id: int(alignment[0], "As.alignment.id"),
      displayedId: int(displayedId, "As.alignment.displayedId"),
      level: int(level, "As.alignment.level"),
      grade: int(grade, "As.alignment.grade"),
      honor: int(honor, "As.alignment.honor"),
      dishonor: int(dishonor, "As.alignment.dishonor"),
      wings: flag(wings, "As.alignment.wings"),
    },
    hp: { current: hpCurrent, max: hpMax },
    energy: { current: energyCurrent, max: energyMax },
    initiative: int(f[7], "As.initiative"),
    prospecting: int(f[8], "As.prospecting"),
    stats,
  };
}

// common/SocketManager.java:1575-1578
function parseLevelUp(line: string): StatsLevelUpPacket {
  return { kind: "stats.levelUp", level: int(rest(line, "AN"), "AN.level") };
}

/** Entradas de la familia (`As`, `AN`). */
export const STATS_ENTRIES: readonly FamilyEntry<StatsPacket>[] = [
  {
    prefix: "As",
    kind: "stats.full",
    source: "client/Player.java:2877-2925",
    parse: parseStats,
  },
  {
    prefix: "AN",
    kind: "stats.levelUp",
    source: "common/SocketManager.java:1575-1578",
    parse: parseLevelUp,
  },
];

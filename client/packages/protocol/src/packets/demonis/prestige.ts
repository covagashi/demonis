import type { FamilyEntry } from "../../entry";
import { fail, flag, int } from "../../fields";
import { decodeJavaUrl } from "../../util/javaUrl";

/**
 * Prestigio de Demonis (sprint 28 T2): `ZPR|S` y `ZPR|C`. Fuente:
 * `feature/prestige/PrestigeRuntime.java:36-44` (`send`, relativa a `02-game/src/`). El texto
 * (`enc`, `:49`) es `URLEncoder.encode` sin cambiar `+`: los espacios llegan como `+`
 * (`decodeJavaUrl` lo cubre). Los números de XP caben en `Number` (el servidor los limita a
 * 2^53, `PrestigePolicy.java:30`): `int` rechaza como `malformed` lo que no sea entero seguro.
 */

/** `Tier.wire` (`PrestigePolicy.java:16`): `vitalidad,atributos,daños,%daños,%resistencias,alcance`. */
export interface PrestigeBonus {
  vitality: number;
  attributes: number;
  damage: number;
  percentDamage: number;
  resistancePercent: number;
  range: number;
}

export interface PrestigeTier {
  rank: number;
  /** XP necesaria del rango (`Tier.required`). */
  required: number;
  bonus: PrestigeBonus;
  /** Clave cosmética decodificada; el servidor real la manda vacía. */
  cosmeticKey: string;
}

/** `ZPR|S|<charId>|<enc nombre>|<nivel>|<rango>|<máximo>|<xp>|<necesaria>|<restante>|<porcentaje 0..10000>|<activo>|<bonus>|<siguiente>`. */
export interface PrestigeStatePacket {
  kind: "demonis.prestigeState";
  charId: number;
  name: string;
  level: number;
  rank: number;
  max: number;
  xp: number;
  needed: number;
  remaining: number;
  /** 0 a 10000. */
  percent: number;
  enabled: boolean;
  bonus: PrestigeBonus;
  next: PrestigeBonus;
}

/** `ZPR|C|<charId>` seguido de `|<rango>;<xpNecesaria>;<bonus>;<enc claveCosmética>` por rango. */
export interface PrestigeCatalogPacket {
  kind: "demonis.prestigeCatalog";
  charId: number;
  tiers: PrestigeTier[];
}

export type PrestigePacket = PrestigeStatePacket | PrestigeCatalogPacket;

function bonus(text: string | undefined, what: string): PrestigeBonus {
  const f = (text ?? "").split(",");
  if (f.length !== 6) return fail(`${what}: ${f.length} campos de bonus`);
  return {
    vitality: int(f[0], `${what}.vitality`),
    attributes: int(f[1], `${what}.attributes`),
    damage: int(f[2], `${what}.damage`),
    percentDamage: int(f[3], `${what}.percentDamage`),
    resistancePercent: int(f[4], `${what}.resistancePercent`),
    range: int(f[5], `${what}.range`),
  };
}

// feature/prestige/PrestigeRuntime.java:41
function parseState(line: string): PrestigeStatePacket {
  const p = line.split("|");
  if (p.length !== 14) return fail(`ZPR|S: ${p.length} campos`);
  return {
    kind: "demonis.prestigeState",
    charId: int(p[2], "ZPR|S.charId"),
    name: decodeJavaUrl(p[3] ?? ""),
    level: int(p[4], "ZPR|S.level"),
    rank: int(p[5], "ZPR|S.rank"),
    max: int(p[6], "ZPR|S.max"),
    xp: int(p[7], "ZPR|S.xp"),
    needed: int(p[8], "ZPR|S.needed"),
    remaining: int(p[9], "ZPR|S.remaining"),
    percent: int(p[10], "ZPR|S.percent"),
    enabled: flag(p[11], "ZPR|S.enabled"),
    bonus: bonus(p[12], "ZPR|S.bonus"),
    next: bonus(p[13], "ZPR|S.next"),
  };
}

// feature/prestige/PrestigeRuntime.java:42
function parseCatalog(line: string): PrestigeCatalogPacket {
  const p = line.split("|");
  if (p.length < 3) return fail(`ZPR|C: ${p.length} campos`);
  return {
    kind: "demonis.prestigeCatalog",
    charId: int(p[2], "ZPR|C.charId"),
    tiers: p.slice(3).map((raw) => {
      const f = raw.split(";");
      if (f.length !== 4) return fail(`ZPR|C rango: ${f.length} campos`);
      return {
        rank: int(f[0], "ZPR|C rango.rank"),
        required: int(f[1], "ZPR|C rango.required"),
        bonus: bonus(f[2], "ZPR|C rango.bonus"),
        cosmeticKey: decodeJavaUrl(f[3] ?? ""),
      };
    }),
  };
}

/** Entradas de la familia. */
export const PRESTIGE_ENTRIES: readonly FamilyEntry<PrestigePacket>[] = [
  {
    prefix: "ZPR|S|",
    kind: "demonis.prestigeState",
    source: "feature/prestige/PrestigeRuntime.java:41",
    parse: parseState,
  },
  {
    prefix: "ZPR|C|",
    kind: "demonis.prestigeCatalog",
    source: "feature/prestige/PrestigeRuntime.java:42",
    parse: parseCatalog,
  },
];

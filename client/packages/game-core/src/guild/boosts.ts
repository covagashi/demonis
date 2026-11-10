/**
 * Mejoras del gremio (sprint 47, H61). Costes y máximos de la tabla `GU.b` del lang `guilds`
 * (`assets-out/lang/es/guilds.json`), que el Flash lee en `GuildInfos.getBoostCostAndCountForCharacteristic`
 * (`dofus/datacenter/GuildInfos.as:269-316`). Coinciden con lo que cobra el servidor en
 * `GuildPackets.boostCaracteristique` y `boostSpellGuild` (`server/game/src/game/handler/GuildPackets.kt:81-146`;
 * Java `game/GameClient.java:7690-7750`): 1 punto por 1 de prospección o sabiduría, 1 por 20 pods,
 * 10 por un recaudador más y 5 por nivel de hechizo.
 *
 * Las letras son las del cable: el Flash traduce `w` a `o` (pods) y `c` a `k` (recaudadores) en
 * `aks/Guild.boostCharacteristic` antes de mandar `gB`.
 */

import type { GuildBoostKey } from "@dc/protocol";

import type { GuildState } from "../state/types";

type Boosts = NonNullable<GuildState["boosts"]>;

export interface GuildBoostRule {
  key: GuildBoostKey;
  /** Puntos que cuesta cada mejora. */
  cost: number;
  /** Lo que suma cada mejora. */
  step: number;
  /** Tope de la característica. */
  max: number;
  /** Valor actual en `gIB`. */
  value: (boosts: Boosts) => number;
}

/** En el orden del Flash (`GuildBoostsViewer.as`): pods, prospección, sabiduría y recaudadores. */
export const GUILD_BOOST_RULES: readonly GuildBoostRule[] = Object.freeze([
  { key: "o", cost: 1, step: 20, max: 5000, value: (b) => b.pods },
  { key: "p", cost: 1, step: 1, max: 500, value: (b) => b.prospecting },
  { key: "x", cost: 1, step: 1, max: 400, value: (b) => b.wisdom },
  { key: "k", cost: 10, step: 1, max: 50, value: (b) => b.collectorsMax },
]);

/** Coste de subir un nivel un hechizo del recaudador (`GU.b.s`, `GuildPackets.kt:137`). */
export const GUILD_SPELL_BOOST_COST = 5;
/** Nivel máximo de un hechizo del recaudador (`GU.b.sm`, `Guild.boostSpell`). */
export const GUILD_SPELL_MAX_LEVEL = 5;

export type GuildBoostCheck = "ok" | "noCapital" | "maxLevel";

export function guildBoostRule(key: GuildBoostKey): GuildBoostRule {
  const rule = GUILD_BOOST_RULES.find((r) => r.key === key);
  if (rule === undefined)
    throw new Error(`mejora de gremio desconocida: ${key}`);
  return rule;
}

/** Si se puede comprar la mejora `key` con los puntos de `boosts`. */
export function checkGuildBoost(
  boosts: Boosts,
  key: GuildBoostKey,
): GuildBoostCheck {
  const rule = guildBoostRule(key);
  if (rule.value(boosts) >= rule.max) return "maxLevel";
  if (boosts.capital < rule.cost) return "noCapital";
  return "ok";
}

/**
 * Si se puede subir el hechizo `spellId`. El servidor solo sube los hechizos que el gremio ya
 * tiene en la lista (`GuildPackets.kt:135`), aunque sea a nivel 0.
 */
export function checkGuildSpellBoost(
  boosts: Boosts,
  spellId: number,
): GuildBoostCheck | "notFound" {
  const spell = boosts.spells.find((s) => s.id === spellId);
  if (spell === undefined) return "notFound";
  if (spell.level >= GUILD_SPELL_MAX_LEVEL) return "maxLevel";
  if (boosts.capital < GUILD_SPELL_BOOST_COST) return "noCapital";
  return "ok";
}

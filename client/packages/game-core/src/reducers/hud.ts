/**
 * Reducers del HUD (sprint 16 T3): `As` (vida, experiencia, PA y PM, energía, kamas), regeneración
 * (`ILS`/`ILF`), pods (`Ow`), barra de hechizos (`SL`/`SM`/`SR`) y barra de objetos
 * (`OrA`/`OrR`). Fuentes en los parsers de `@dc/protocol` (`packets/hud.ts`, `packets/stats.ts`).
 */

import type { PacketOf } from "@dc/protocol";

import { regeneratedHp } from "../rules/regen";
import { EMPTY_STATS_SHEET } from "../state/initial";
import type {
  InventoryState,
  SessionState,
  SpellEntry,
  StatsState,
} from "../state/types";

/**
 * Estadísticas vacías: en la entrada al mundo `ILS` llega antes que el primer `As` (escenario
 * `bot-enter-dctest1`), y su ritmo no se puede perder. El `As` siguiente rellena el resto.
 */
const EMPTY_STATS: StatsState = {
  xp: { current: 0, min: 0, max: 0 },
  hp: { current: 0, max: 0 },
  energy: { current: 0, max: 0 },
  ap: 0,
  mp: 0,
  range: 0,
  regen: null,
  ...EMPTY_STATS_SHEET,
};

/** `As`: rebasa la vida y reinicia el reloj de la regeneración en curso. */
export function reduceStatsFull(
  state: SessionState,
  packet: PacketOf<"stats.full">,
  now: number,
): SessionState {
  const previous = state.stats?.regen ?? null;
  const stats: StatsState = {
    xp: { ...packet.xp },
    hp: { ...packet.hp },
    energy: { ...packet.energy },
    ap: packet.stats[111]?.total ?? 0,
    mp: packet.stats[128]?.total ?? 0,
    range: packet.stats[117]?.total ?? 0,
    regen: previous === null ? null : { msPerHp: previous.msPerHp, since: now },
    capital: packet.capital,
    spellPoints: packet.spellPoints,
    alignment: { ...packet.alignment },
    initiative: packet.initiative,
    prospecting: packet.prospecting,
    effects: packet.stats,
  };
  return {
    ...state,
    stats,
    inventory: { ...state.inventory, kamas: packet.kamas },
  };
}

/** `AN<nivel>`: el personaje sube de nivel; el `As` que sigue trae el resto. */
export function reduceLevelUp(
  state: SessionState,
  packet: PacketOf<"stats.levelUp">,
): SessionState {
  if (state.character === null) return state;
  return {
    ...state,
    character: { ...state.character, level: packet.level },
  };
}

/** `ILS<ms>`: conserva lo ya regenerado al cambiar de ritmo y arranca el reloj ahora. */
export function reduceRegenStart(
  state: SessionState,
  packet: PacketOf<"stats.regenStart">,
  now: number,
): SessionState {
  const base = state.stats ?? EMPTY_STATS;
  const stats: StatsState = {
    ...base,
    hp: { ...base.hp, current: regeneratedHp(base, now) },
    regen: { msPerHp: packet.msPerHp, since: now },
  };
  return { ...state, stats };
}

/**
 * `ILF0` para la regeneración. `ILF<n>` con `n > 0` solo informa de los PV recuperados que el
 * cliente ya cuenta con su propio reloj: no cambia nada.
 */
export function reduceRegenStop(
  state: SessionState,
  packet: PacketOf<"stats.regenStop">,
  now: number,
): SessionState {
  if (state.stats === null || packet.restored !== 0) return state;
  const stats: StatsState = {
    ...state.stats,
    hp: { ...state.stats.hp, current: regeneratedHp(state.stats, now) },
    regen: null,
  };
  return { ...state, stats };
}

export function reducePods(
  state: SessionState,
  packet: PacketOf<"inventory.pods">,
): SessionState {
  return {
    ...state,
    inventory: {
      ...state.inventory,
      pods: { used: packet.used, max: packet.max },
    },
  };
}

/** `SL`: la lista completa sustituye a la barra y al libro de hechizos. */
export function reduceSpellList(
  state: SessionState,
  packet: PacketOf<"spell.list">,
): SessionState {
  const byId = new Map<number, SpellEntry>();
  const shortcuts = new Map<number, number>();
  for (const spell of packet.spells) {
    byId.set(spell.id, { id: spell.id, level: spell.level });
    if (spell.position !== null) shortcuts.set(spell.position, spell.id);
  }
  return { ...state, spells: { ...state.spells, byId, shortcuts } };
}

/** `SUK<id>~<nivel>`: el hechizo pasa a ese nivel (los puntos los trae el `As` siguiente). */
export function reduceSpellUpgradeOk(
  state: SessionState,
  packet: PacketOf<"spell.upgradeOk">,
): SessionState {
  const byId = new Map(state.spells.byId);
  byId.set(packet.spellId, { id: packet.spellId, level: packet.level });
  // Tras olvidar un hechizo el servidor cierra la ventana y manda `SUK` (`GameClient.java:10069-10085`).
  return { ...state, spells: { ...state.spells, byId, forgetOpen: false } };
}

/** `SUE`: subida o bajada rechazada; solo se cuenta para que la UI avise. */
export function reduceSpellUpgradeError(state: SessionState): SessionState {
  return {
    ...state,
    spells: { ...state.spells, upgradeErrors: state.spells.upgradeErrors + 1 },
  };
}

/** `SB<efecto>;<hechizo>;<valor>`: boost de hechizo; el valor 0 lo quita. */
export function reduceSpellBoost(
  state: SessionState,
  packet: PacketOf<"spell.boost">,
): SessionState {
  const boosts = new Map(state.spells.boosts);
  const forSpell = new Map(boosts.get(packet.spellId));
  if (packet.value === 0) forSpell.delete(packet.effectId);
  else forSpell.set(packet.effectId, packet.value);
  if (forSpell.size === 0) boosts.delete(packet.spellId);
  else boosts.set(packet.spellId, forSpell);
  return { ...state, spells: { ...state.spells, boosts } };
}

/** `SM<id>|<pos>`: el hechizo se mueve (su hueco anterior queda libre). */
export function reduceSpellMoved(
  state: SessionState,
  packet: PacketOf<"spell.moved">,
): SessionState {
  const shortcuts = new Map(state.spells.shortcuts);
  for (const [position, id] of shortcuts) {
    if (id === packet.spellId) shortcuts.delete(position);
  }
  shortcuts.set(packet.position, packet.spellId);
  return { ...state, spells: { ...state.spells, shortcuts } };
}

export function reduceSpellRemoved(
  state: SessionState,
  packet: PacketOf<"spell.removed">,
): SessionState {
  if (!state.spells.shortcuts.has(packet.position)) return state;
  const shortcuts = new Map(state.spells.shortcuts);
  shortcuts.delete(packet.position);
  return { ...state, spells: { ...state.spells, shortcuts } };
}

function withShortcuts(
  state: SessionState,
  shortcuts: InventoryState["shortcuts"],
): SessionState {
  return { ...state, inventory: { ...state.inventory, shortcuts } };
}

export function reduceItemShortcutAdded(
  state: SessionState,
  packet: PacketOf<"item.shortcutAdded">,
): SessionState {
  const shortcuts = new Map(state.inventory.shortcuts);
  shortcuts.set(packet.position, packet.shortcut);
  return withShortcuts(state, shortcuts);
}

export function reduceItemShortcutRemoved(
  state: SessionState,
  packet: PacketOf<"item.shortcutRemoved">,
): SessionState {
  if (!state.inventory.shortcuts.has(packet.position)) return state;
  const shortcuts = new Map(state.inventory.shortcuts);
  shortcuts.delete(packet.position);
  return withShortcuts(state, shortcuts);
}

/** `SF+`/`SF-`: abre o cierra la ventana de olvidar un hechizo. */
export function reduceSpellForget(
  state: SessionState,
  packet: PacketOf<"spell.forget">,
): SessionState {
  if (state.spells.forgetOpen === packet.open) return state;
  return { ...state, spells: { ...state.spells, forgetOpen: packet.open } };
}

/**
 * Reducers del HUD (sprint 16 T3): `As` (vida, experiencia, PA y PM, energía, kamas), regeneración
 * (`ILS`/`ILF`), pods (`Ow`), barra de hechizos (`SL`/`SM`/`SR`) y barra de objetos
 * (`OrA`/`OrR`). Fuentes en los parsers de `@dc/protocol` (`packets/hud.ts`, `packets/stats.ts`).
 */

import type { PacketOf } from "@dc/protocol";

import { regeneratedHp } from "../rules/regen";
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
  };
  return {
    ...state,
    stats,
    inventory: { ...state.inventory, kamas: packet.kamas },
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

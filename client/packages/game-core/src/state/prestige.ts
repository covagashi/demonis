/**
 * Estado y reducer del Prestigio de Demonis (sprint 28 T2). Fuente:
 * `feature/prestige/PrestigeRuntime.java:36-48` (relativa a `02-game/src/`); formatos reales en
 * `sprints/reports/sprint-28-t1.md` y goldens en `fixtures/golden/demonis/prestige-*`.
 *
 * `ZPR|S` llega muy a menudo (al entrar, tras cada `As`, en cada `YPR`): el reducer lo acepta en
 * cualquier momento y **no** abre ninguna ventana. Un paquete con `charId` distinto del personaje
 * de la sesión no cambia el estado. `ZPR|S` no borra `tiers` (el catálogo solo llega con
 * `YPR|OPEN`); un `ZPR|C` que llegue antes que el primer `ZPR|S` se descarta (el servidor manda
 * siempre el estado primero, `PrestigeRuntime.java:41-42`).
 */

import type {
  PrestigeBonus,
  PrestigeCatalogPacket,
  PrestigeStatePacket,
  PrestigeTier,
  ServerPacket,
} from "@dc/protocol";

import type { SessionState } from "./types";

export type { PrestigeBonus, PrestigeTier };

export interface PrestigeState {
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
  /** Catálogo de rangos (`ZPR|C`); `null` hasta el primero. */
  tiers: PrestigeTier[] | null;
}

function fromState(
  packet: PrestigeStatePacket,
  tiers: PrestigeTier[] | null,
): PrestigeState {
  return {
    rank: packet.rank,
    max: packet.max,
    xp: packet.xp,
    needed: packet.needed,
    remaining: packet.remaining,
    percent: packet.percent,
    enabled: packet.enabled,
    bonus: packet.bonus,
    next: packet.next,
    tiers,
  };
}

function withPrestige(
  state: SessionState,
  prestige: PrestigeState | null,
): SessionState {
  return { ...state, demonis: { ...state.demonis, prestige } };
}

function fromOwnCharacter(
  state: SessionState,
  packet: PrestigeStatePacket | PrestigeCatalogPacket,
): boolean {
  return state.character !== null && packet.charId === state.character.id;
}

/** Reducer de `ZPR|S` y `ZPR|C`. Se aplica después del reducer principal. */
export function reducePrestige(
  state: SessionState,
  packet: ServerPacket,
): SessionState {
  const current = state.demonis.prestige;
  switch (packet.kind) {
    case "char.selected":
      return current === null ? state : withPrestige(state, null);
    case "demonis.prestigeState":
      if (!fromOwnCharacter(state, packet)) return state;
      return withPrestige(state, fromState(packet, current?.tiers ?? null));
    case "demonis.prestigeCatalog":
      if (!fromOwnCharacter(state, packet) || current === null) return state;
      return withPrestige(state, { ...current, tiers: packet.tiers });
    default:
      return state;
  }
}

/**
 * Lo mínimo que se guarda de los paquetes de entrada al juego y al mapa (sprint 32 T4.1).
 * Fuentes relativas a `02-game/src/`: `eL` (`client/Player.java:903-907`), `ZS`
 * (`common/SocketManager.java:281-285`), `YRC` (`client/Player.java:2419`), `GDD`
 * (`server/game/src/game/handler/GamePackets.kt:1000`; Demonis 1.14.8 ya no lo envía) y `EW` (`client/Player.java:7387-7421`). `al` (estado de las
 * subáreas, `common/SocketManager.java:293-297`) se parsea y no deja rastro: va con la conquista,
 * excluida del cliente.
 */

import type { ServerPacket } from "@dc/protocol";

import type { SessionState } from "./types";

export interface WorldEntryState {
  /** Ids de los gestos conocidos (`eL`, bits de la máscara). */
  emotes: readonly number[];
  /** Alineación del personaje (`ZS`). */
  alignment: number;
  /** Escudo rúnico (`YRC`); `null` hasta el primero. */
  runeShield: { colorMode: string; enabled: boolean } | null;
  /** Máscara de capacidades del mapa actual (`GDD`); `null` hasta el `GDD` del mapa. */
  mapCapabilities: number | null;
  /** Artesanos públicos del mapa (`EW`): actor -> skills. */
  publicCrafts: ReadonlyMap<number, readonly number[]>;
}

export function createWorldEntryState(): WorldEntryState {
  return {
    emotes: [],
    alignment: 0,
    runeShield: null,
    mapCapabilities: null,
    publicCrafts: new Map(),
  };
}

function withEntry(state: SessionState, next: WorldEntryState): SessionState {
  return { ...state, worldEntry: next };
}

/** Reducer de `eL`, `ZS`, `YRC`, `GDD` y `EW`. Se aplica tras el principal. */
export function reduceWorldEntry(
  state: SessionState,
  packet: ServerPacket,
): SessionState {
  const current = state.worldEntry;
  switch (packet.kind) {
    case "char.selected":
      return withEntry(state, createWorldEntryState());
    case "char.emotes":
      // «Sentarse» (1) no llega nunca en la máscara: `2 shl (1 - 2)` desborda a 0
      // (`server/game/src/client/Player.kt:181-184`), pero todo personaje lo tiene
      // (`Player.kt:108`) y el servidor lo acepta en `eU1`.
      return withEntry(state, {
        ...current,
        emotes: packet.emotes.includes(1)
          ? packet.emotes.slice()
          : [1, ...packet.emotes],
      });
    case "char.alignment":
      return withEntry(state, { ...current, alignment: packet.alignment });
    case "demonis.runeShield":
      return withEntry(state, {
        ...current,
        runeShield: {
          colorMode: packet.colorMode,
          enabled: packet.enabled,
        },
      });
    case "map.data":
      if (current.mapCapabilities === null && current.publicCrafts.size === 0)
        return state;
      return withEntry(state, {
        ...current,
        mapCapabilities: null,
        publicCrafts: new Map(),
      });
    case "map.capabilities":
      return withEntry(state, { ...current, mapCapabilities: packet.mask });
    case "job.publicCrafts": {
      const publicCrafts = new Map(current.publicCrafts);
      // `EW+<id>|` sin skills: ya no puede trabajar aquí (`Player.java:7397-7401`).
      if (packet.visible && packet.skills.length > 0)
        publicCrafts.set(packet.actorId, packet.skills.slice());
      else publicCrafts.delete(packet.actorId);
      return withEntry(state, { ...current, publicCrafts });
    }
    default:
      return state;
  }
}

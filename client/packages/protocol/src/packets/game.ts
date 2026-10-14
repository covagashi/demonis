import type { FamilyEntry } from "../entry";

/**
 * Familia `game`: saludo del servidor de juego. Fuentes relativas a `02-game/src/`.
 * Formato exacto: sprints/sprint-02-protocolo-base.md, T5.
 */

/** `HG`, primer paquete tras la política XML (`game/GameClient.java:132`). */
export interface GameHelloPacket {
  kind: "game.hello";
}

export type GamePacket = GameHelloPacket;

// game/GameClient.java:132
function parseHello(): GameHelloPacket {
  return { kind: "game.hello" };
}

/** Entradas de la familia (`HG`). */
export const GAME_ENTRIES: readonly FamilyEntry<GamePacket>[] = [
  {
    prefix: "HG",
    kind: "game.hello",
    source: "game/GameClient.java:132",
    parse: parseHello,
  },
];

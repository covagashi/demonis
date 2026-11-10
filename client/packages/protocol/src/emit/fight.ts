import { wireInt } from "./numbers";

/**
 * Emisores de pelea (sprint 17). Fuentes relativas a `02-game/src/`, líneas de 1.8.102. El
 * movimiento en pelea usa `out.move.request` y el acuse `out.move.ack`; `GC1` es
 * `out.game.gameCreate()`.
 */
export interface FightOut {
  /** `Gp<celda>` (`game/GameClient.java:7515-7524`; `fight/Fight.java:4162`). */
  place(cell: number): string;
  /** `Gm<id>` (`game/GameClient.java:6483-6500`; `fight/Fight.java:4185`). */
  swap(fighterId: number): string;
  /** `Gm<id>;<celda>` (`game/GameClient.java:6483-6500`; `fight/Fight.java:4243`). */
  moveControlled(fighterId: number, cell: number): string;
  /** `GR1` / `GR0` (`game/GameClient.java:7589-7661`). */
  ready(ready: boolean): string;
  /** `GA300<hechizo>;<celda>` (`game/GameClient.java:6889-6937`; `fight/Fight.java:3241`). */
  castSpell(spellId: number, cell: number): string;
  /** `GA303<celda>` (`game/GameClient.java:6939-6957`; `fight/Fight.java:3063`). */
  weaponAttack(cell: number): string;
  /** `Gt` (`game/GameClient.java:6470-6479`; `fight/Fight.java:2553`). */
  pass(): string;
  /** `GQ` (`game/GameClient.java:7526-7587`). */
  leave(): string;
  /** `GQ<idJugador>` (`game/GameClient.java:7526-7587`). */
  kick(playerId: number): string;
  /**
   * `fN` bloquear, `fP` solo grupo, `fH` pedir ayuda, `fS` espectadores: alterna la opción
   * (`game/GameClient.java:6337-6380`).
   */
  toggleOption(option: "lock" | "partyOnly" | "help" | "spectators"): string;
  /** `fL`: lista de peleas del mapa (`game/GameClient.java:6358-6360`). */
  listFights(): string;
  /** `fD<id>`: luchadores de una pelea (`game/GameClient.java:6340-6351`). */
  fightDetails(fightId: number): string;
  /**
   * `GA903<pelea>` espectar, `GA903<pelea>;<jefe>` unirse al bando de ese jefe
   * (`game/GameClient.java:6611-6613,7085-7140`).
   */
  joinFight(fightId: number, leaderId?: number): string;
  /** `GA900<id>` (`game/GameClient.java:6593-6597,7005-7046`). */
  challenge(playerId: number): string;
  /** `GA901<id>` (`game/GameClient.java:6599-6603,7048-7068`). */
  acceptChallenge(playerId: number): string;
  /** `GA902<id>` (`game/GameClient.java:6605-6609,7070-7083`). */
  refuseChallenge(playerId: number): string;
  /**
   * `Gf<celda>`: enseña una celda al equipo; el servidor contesta `Gf<id>|<celda>` a los del
   * equipo (`game/GameClient.java:6409-6411,7302-7316`; `fight/Fight.java:2955-2968`).
   */
  showCell(cell: number): string;
  /**
   * `Gdi<reto>`: pide ver el objetivo del reto; el servidor contesta `Gf<objetivo>|<celda>` solo a
   * quien lo pide (`game/GameClient.java:6403-6405,7292-7300`; `fight/Challenge.java:116-123`).
   */
  showChallengeTarget(challengeType: number): string;
  /**
   * `GA909<id>`: atacar al recaudador del mapa (`game/GameClient.java:6621-6630,7240-7266`;
   * `dofus/aks/GameActions.as:67-70`). El id es el negativo del actor.
   */
  attackCollector(collectorId: number): string;
}

// game/GameClient.java:7515-7524
function place(cell: number): string {
  return `Gp${wireInt(cell, "Gp.cell")}`;
}

// game/GameClient.java:6483-6500 (un solo campo: `exchangePlace2`)
function swap(fighterId: number): string {
  return `Gm${wireInt(fighterId, "Gm.fighterId")}`;
}

// game/GameClient.java:6483-6500 (dos campos: `moveControlledPreparation`)
function moveControlled(fighterId: number, cell: number): string {
  return `Gm${wireInt(fighterId, "Gm.fighterId")};${wireInt(cell, "Gm.cell")}`;
}

// game/GameClient.java:7589-7661 (`packet.charAt(2)`)
function ready(isReady: boolean): string {
  return isReady ? "GR1" : "GR0";
}

// game/GameClient.java:6889-6937 (`GA300<hechizo>;<celda>`)
function castSpell(spellId: number, cell: number): string {
  return `GA300${wireInt(spellId, "GA300.spellId")};${wireInt(cell, "GA300.cell")}`;
}

// game/GameClient.java:6939-6957 (`packet.substring(5)`)
function weaponAttack(cell: number): string {
  return `GA303${wireInt(cell, "GA303.cell")}`;
}

// game/GameClient.java:6470-6479
function pass(): string {
  return "Gt";
}

// game/GameClient.java:7526-7587
function leave(): string {
  return "GQ";
}

// game/GameClient.java:7526-7587 (`packet.substring(2)`)
function kick(playerId: number): string {
  return `GQ${wireInt(playerId, "GQ.playerId")}`;
}

// game/GameClient.java:6358-6360
function listFights(): string {
  return "fL";
}

// game/GameClient.java:6340-6351
function fightDetails(fightId: number): string {
  return `fD${wireInt(fightId, "fD.fightId")}`;
}

// game/GameClient.java:6611-6613,7085-7140
function joinFight(fightId: number, leaderId?: number): string {
  const id = wireInt(fightId, "GA903.fightId");
  return leaderId === undefined
    ? `GA903${id}`
    : `GA903${id};${wireInt(leaderId, "GA903.leaderId")}`;
}

const OPTION_PACKET = {
  lock: "fN",
  partyOnly: "fP",
  help: "fH",
  spectators: "fS",
} as const;

// game/GameClient.java:6337-6380
function toggleOption(option: keyof typeof OPTION_PACKET): string {
  const line = OPTION_PACKET[option];
  if (line === undefined)
    throw new RangeError(`toggleOption: ${String(option)}`);
  return line;
}

// game/GameClient.java:6593-6597,7005-7046
function challenge(playerId: number): string {
  return `GA900${wireInt(playerId, "GA900.playerId")}`;
}

// game/GameClient.java:6599-6603,7048-7068
function acceptChallenge(playerId: number): string {
  return `GA901${wireInt(playerId, "GA901.playerId")}`;
}

// game/GameClient.java:6605-6609,7070-7083
function refuseChallenge(playerId: number): string {
  return `GA902${wireInt(playerId, "GA902.playerId")}`;
}

// game/GameClient.java:6409-6411,7302-7316
function showCell(cell: number): string {
  return `Gf${wireInt(cell, "Gf.cell")}`;
}

// game/GameClient.java:6403-6405,7292-7300 (`packet.split("i")[1]`)
function showChallengeTarget(challengeType: number): string {
  return `Gdi${wireInt(challengeType, "Gdi.challengeType")}`;
}

// game/GameClient.java:6621-6630,7240-7266
function attackCollector(collectorId: number): string {
  return `GA909${wireInt(collectorId, "GA909.collectorId")}`;
}

export const fight: FightOut = Object.freeze({
  place,
  swap,
  moveControlled,
  ready,
  castSpell,
  weaponAttack,
  pass,
  leave,
  kick,
  toggleOption,
  listFights,
  fightDetails,
  joinFight,
  challenge,
  acceptChallenge,
  refuseChallenge,
  showCell,
  showChallengeTarget,
  attackCollector,
});

import { wireInt } from "./numbers";

/**
 * Emisores de pelea (sprint 17). Fuentes relativas a `02-game/src/`, líneas de 1.8.102. El
 * movimiento en pelea usa `out.move.request` y el acuse `out.move.ack`; `GC1` es
 * `out.game.gameCreate()`.
 */
export interface FightOut {
  /** `Gp<celda>` (`game/GameClient.java:7495-7504`; `fight/Fight.java:4153`). */
  place(cell: number): string;
  /** `Gm<id>` (`game/GameClient.java:6466-6483`; `fight/Fight.java:4176`). */
  swap(fighterId: number): string;
  /** `Gm<id>;<celda>` (`game/GameClient.java:6466-6483`; `fight/Fight.java:4234`). */
  moveControlled(fighterId: number, cell: number): string;
  /** `GR1` / `GR0` (`game/GameClient.java:7569-7641`). */
  ready(ready: boolean): string;
  /** `GA300<hechizo>;<celda>` (`game/GameClient.java:6872-6920`; `fight/Fight.java:3233`). */
  castSpell(spellId: number, cell: number): string;
  /** `GA303<celda>` (`game/GameClient.java:6922-6940`; `fight/Fight.java:3056`). */
  weaponAttack(cell: number): string;
  /** `Gt` (`game/GameClient.java:6453-6462`; `fight/Fight.java:2548`). */
  pass(): string;
  /** `GQ` (`game/GameClient.java:7506-7567`). */
  leave(): string;
  /** `GQ<idJugador>` (`game/GameClient.java:7506-7567`). */
  kick(playerId: number): string;
  /** `GA900<id>` (`game/GameClient.java:6576-6580,6988-7029`). */
  challenge(playerId: number): string;
  /** `GA901<id>` (`game/GameClient.java:6582-6586,7031-7051`). */
  acceptChallenge(playerId: number): string;
  /** `GA902<id>` (`game/GameClient.java:6588-6592,7053-7066`). */
  refuseChallenge(playerId: number): string;
}

// game/GameClient.java:7495-7504
function place(cell: number): string {
  return `Gp${wireInt(cell, "Gp.cell")}`;
}

// game/GameClient.java:6466-6483 (un solo campo: `exchangePlace2`)
function swap(fighterId: number): string {
  return `Gm${wireInt(fighterId, "Gm.fighterId")}`;
}

// game/GameClient.java:6466-6483 (dos campos: `moveControlledPreparation`)
function moveControlled(fighterId: number, cell: number): string {
  return `Gm${wireInt(fighterId, "Gm.fighterId")};${wireInt(cell, "Gm.cell")}`;
}

// game/GameClient.java:7569-7641 (`packet.charAt(2)`)
function ready(isReady: boolean): string {
  return isReady ? "GR1" : "GR0";
}

// game/GameClient.java:6872-6920 (`GA300<hechizo>;<celda>`)
function castSpell(spellId: number, cell: number): string {
  return `GA300${wireInt(spellId, "GA300.spellId")};${wireInt(cell, "GA300.cell")}`;
}

// game/GameClient.java:6922-6940 (`packet.substring(5)`)
function weaponAttack(cell: number): string {
  return `GA303${wireInt(cell, "GA303.cell")}`;
}

// game/GameClient.java:6453-6462
function pass(): string {
  return "Gt";
}

// game/GameClient.java:7506-7567
function leave(): string {
  return "GQ";
}

// game/GameClient.java:7506-7567 (`packet.substring(2)`)
function kick(playerId: number): string {
  return `GQ${wireInt(playerId, "GQ.playerId")}`;
}

// game/GameClient.java:6576-6580,6988-7029
function challenge(playerId: number): string {
  return `GA900${wireInt(playerId, "GA900.playerId")}`;
}

// game/GameClient.java:6582-6586,7031-7051
function acceptChallenge(playerId: number): string {
  return `GA901${wireInt(playerId, "GA901.playerId")}`;
}

// game/GameClient.java:6588-6592,7053-7066
function refuseChallenge(playerId: number): string {
  return `GA902${wireInt(playerId, "GA902.playerId")}`;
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
  challenge,
  acceptChallenge,
  refuseChallenge,
});

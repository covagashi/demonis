import { wireInt } from "./numbers";

/**
 * Emisores del HUD: barras de hechizos y de objetos, e invitación a grupo (sprint 16, T3).
 * Fuentes relativas a `02-game/src/`.
 */
export interface HudOut {
  /** `SM<idHechizo>|<posición decimal>` (`game/GameClient.java:10060-10077`). */
  moveSpell(spellId: number, position: number): string;
  /** `SR<posición>` (`game/GameClient.java:10079-10098`). */
  removeSpell(position: number): string;
  /**
   * `OrA<pos>;<guid DECIMAL>`; `-n` (1 a 10) es un conjunto rápido
   * (`game/GameClient.java:8583-8614`). El guid de `ASK`/`OAKO` viaja en hex: aquí ya va en número.
   */
  setItemShortcut(position: number, guid: number): string;
  /** `OrM<vieja>;<nueva>` (`game/GameClient.java:8615-8636`). */
  moveItemShortcut(from: number, to: number): string;
  /** `OrR<pos>` (`game/GameClient.java:8637-8646`). */
  removeItemShortcut(position: number): string;
  /** `AB<stat>|<puntos>`, stat 10 a 15 (`game/GameClient.java:1977-1990`). */
  boostStat(statId: number, points: number): string;
  /** `SB<hechizo>`: sube un nivel (`game/GameClient.java:10013-10026`). */
  upgradeSpell(spellId: number): string;
  /** `SD<hechizo>`: baja un nivel; no en pelea (`game/GameClient.java:10028-10045`). */
  downgradeSpell(spellId: number): string;
  /** `PI<nombre>`, el nombre tal cual (`game/GameClient.java:9520-9522,9645-9650`). */
  partyInvite(name: string): string;
  /** `PA`: acepta la invitación (`game/GameClient.java:9535-9564`). */
  partyAccept(): string;
  /** `PR`: rechaza la invitación (`game/GameClient.java:9677-9689`). */
  partyRefuse(): string;
  /** `PV`: salgo del grupo (`game/GameClient.java:9691-9701`). */
  partyLeave(): string;
  /** `PV<id>`: el jefe expulsa a un miembro (`game/GameClient.java:9702-9719`). */
  partyKick(id: number): string;
  /** `PF+<id>` / `PF-<id>`: seguir o dejar de seguir (`game/GameClient.java:9566-9599`). */
  partyFollow(id: number, on: boolean): string;
  /** `PG+<id>` / `PG-<id>`: todos siguen o dejan de seguir (`game/GameClient.java:9601-9643`). */
  partyFollowAll(id: number, on: boolean): string;
  /** `PW`: pide la posición del grupo, responde `IH` (`game/GameClient.java:9722-9738`). */
  partyLocate(): string;
}

export const hud: HudOut = Object.freeze({
  moveSpell: (spellId: number, position: number) =>
    `SM${wireInt(spellId, "SM.spellId")}|${wireInt(position, "SM.position")}`,
  removeSpell: (position: number) => `SR${wireInt(position, "SR.position")}`,
  setItemShortcut: (position: number, guid: number) =>
    `OrA${wireInt(position, "OrA.position")};${wireInt(guid, "OrA.guid")}`,
  moveItemShortcut: (from: number, to: number) =>
    `OrM${wireInt(from, "OrM.from")};${wireInt(to, "OrM.to")}`,
  removeItemShortcut: (position: number) =>
    `OrR${wireInt(position, "OrR.position")}`,
  boostStat: (statId: number, points: number) =>
    `AB${wireInt(statId, "AB.statId")}|${wireInt(points, "AB.points")}`,
  upgradeSpell: (spellId: number) => `SB${wireInt(spellId, "SB.spellId")}`,
  downgradeSpell: (spellId: number) => `SD${wireInt(spellId, "SD.spellId")}`,
  partyInvite: (name: string) => `PI${name}`,
  partyAccept: () => "PA",
  partyRefuse: () => "PR",
  partyLeave: () => "PV",
  partyKick: (id: number) => `PV${wireInt(id, "PV.id")}`,
  partyFollow: (id: number, on: boolean) =>
    `PF${on ? "+" : "-"}${wireInt(id, "PF.id")}`,
  partyFollowAll: (id: number, on: boolean) =>
    `PG${on ? "+" : "-"}${wireInt(id, "PG.id")}`,
  partyLocate: () => "PW",
});

import { wireInt } from "./numbers";

/**
 * Emisores del HUD: barras de hechizos y de objetos, e invitación a grupo (sprint 16, T3).
 * Fuentes relativas a `02-game/src/`.
 */
export interface HudOut {
  /** `SM<idHechizo>|<posición decimal>` (`game/GameClient.java:10082-10099`). */
  moveSpell(spellId: number, position: number): string;
  /** `SR<posición>` (`game/GameClient.java:10101-10120`). */
  removeSpell(position: number): string;
  /**
   * `OrA<pos>;<guid DECIMAL>`; `-n` (1 a 10) es un conjunto rápido
   * (`game/GameClient.java:8603-8634`). El guid de `ASK`/`OAKO` viaja en hex: aquí ya va en número.
   */
  setItemShortcut(position: number, guid: number): string;
  /** `OrM<vieja>;<nueva>` (`game/GameClient.java:8635-8656`). */
  moveItemShortcut(from: number, to: number): string;
  /** `OrR<pos>` (`game/GameClient.java:8657-8666`). */
  removeItemShortcut(position: number): string;
  /** `AB<stat>|<puntos>`, stat 10 a 15 (`game/GameClient.java:1990-2003`). */
  boostStat(statId: number, points: number): string;
  /** `SB<hechizo>`: sube un nivel (`game/GameClient.java:10035-10048`). */
  upgradeSpell(spellId: number): string;
  /** `SD<hechizo>`: baja un nivel; no en pelea (`game/GameClient.java:10050-10067`). */
  downgradeSpell(spellId: number): string;
  /** `SF<hechizo>`: olvida el hechizo (vuelve al nivel 1); `SF-1` cierra (`game/GameClient.java:10069-10085`). */
  forgetSpell(spellId: number): string;
  /** `PI<nombre>`, el nombre tal cual (`game/GameClient.java:9542-9544,9667-9672`). */
  partyInvite(name: string): string;
  /** `PA`: acepta la invitación (`game/GameClient.java:9557-9586`). */
  partyAccept(): string;
  /** `PR`: rechaza la invitación (`game/GameClient.java:9699-9711`). */
  partyRefuse(): string;
  /** `PV`: salgo del grupo (`game/GameClient.java:9713-9723`). */
  partyLeave(): string;
  /** `PV<id>`: el jefe expulsa a un miembro (`game/GameClient.java:9724-9741`). */
  partyKick(id: number): string;
  /** `PF+<id>` / `PF-<id>`: seguir o dejar de seguir (`game/GameClient.java:9588-9621`). */
  partyFollow(id: number, on: boolean): string;
  /** `PG+<id>` / `PG-<id>`: todos siguen o dejan de seguir (`game/GameClient.java:9623-9665`). */
  partyFollowAll(id: number, on: boolean): string;
  /** `PW`: pide la posición del grupo, responde `IH` (`game/GameClient.java:9744-9760`). */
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
  forgetSpell: (spellId: number) => `SF${wireInt(spellId, "SF.spellId")}`,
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

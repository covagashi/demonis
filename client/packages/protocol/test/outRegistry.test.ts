import { describe, expect, it } from "vitest";

import { out } from "../src/emit/index";
import { OUT_REGISTRY } from "../src/registry/outRegistry";
import { EMIT_CASES } from "./golden/emit-cases";

const UUID = "123e4567-e89b-12d3-a456-426614174000";

/** Emisores que `EMIT_CASES` no cubre (no hay captura real): una llamada válida por emisor. */
const MANUAL_SAMPLES: Readonly<Record<string, () => string>> = {
  "login.credentials": () =>
    out.login.credentials("usuario", "clave", "abcdefgh"),
  "login.nickname": () => out.login.nickname("Pippop"),
  "basic.emote": () => out.basic.emote(1),
  "basic.direction": () => out.basic.direction(3),
  "basic.freeSoul": () => out.basic.freeSoul(),
  "basic.whoIs": () => out.basic.whoIs("Dcdos"),
  "basic.away": () => out.basic.away(),
  "basic.invisible": () => out.basic.invisible(),
  "basic.gmMove": () => out.basic.gmMove(4, -18),
  "basic.acceptMarriage": () => out.basic.acceptMarriage(38),
  "basic.refuseMarriage": () => out.basic.refuseMarriage(38),
  "basic.signQuest": () => out.basic.signQuest(61),
  "game.resetCharacter": () => out.game.resetCharacter(38),
  "chat.smiley": () => out.chat.smiley(3),
  "game.attributeGift": () => out.game.attributeGift(2475, 38),
  "game.resetStats": () => out.game.resetStats(true),
  "friends.joinSpouse": () => out.friends.joinSpouse(),
  "item.obviDissociate": () => out.item.obviDissociate(9, 1),
  "item.obviFeed": () => out.item.obviFeed(9, 1, 10),
  "item.obviSkin": () => out.item.obviSkin(9, 1, 3),
  "item.link": () => out.item.link(9),
  "friends.followSpouse": () => out.friends.followSpouse(true),
  "exchange.openMountInventory": () => out.exchange.openMountInventory(),
  "exchange.requestCraft": () => out.exchange.requestCraft(12, 39, 27),
  "demonis.bankCraftRead": () => out.demonis.bankCraftRead(),
  "demonis.bankCraftMake": () =>
    out.demonis.bankCraftMake(
      "de01fa06-2c44-40b6-aef3-560e1071a9d5",
      1,
      468,
      2,
      false,
    ),
  "demonis.bankCraftClose": () =>
    out.demonis.bankCraftClose("de01fa06-2c44-40b6-aef3-560e1071a9d5"),
  "exchange.payItem": () => out.exchange.payItem(1, true, 729932, 2),
  "exchange.payKamas": () => out.exchange.payKamas(2, 50),
  "job.findCrafters": () => out.job.findCrafters(25),
  "guild.teleportFarm": () => out.guild.teleportFarm(8848),
  "guild.teleportHouse": () => out.guild.teleportHouse(12),
  "guild.removeCollector": () => out.guild.removeCollector(-50),
  "guild.joinDefense": () => out.guild.joinDefense(-50),
  "guild.leaveDefense": () => out.guild.leaveDefense(-50),
  "house.guild": () => out.house.guild("share"),
  "house.guildRights": () => out.house.guildRights(170),
  "mount.removeParkObject": () => out.mount.removeParkObject(201),
  "job.publicMode": () => out.job.publicMode(true),
  "exchange.openOwnStore": () => out.exchange.openOwnStore(38),
  "exchange.sellInStore": () => out.exchange.sellInStore(9, 2, 100),
  "exchange.buyFromMerchant": () => out.exchange.buyFromMerchant(9, 2),
  "exchange.askMerchantMode": () => out.exchange.askMerchantMode(),
  "exchange.confirmMerchantMode": () => out.exchange.confirmMerchantMode(),
  "fight.toggleOption": () => out.fight.toggleOption("lock"),
  "fight.listFights": () => out.fight.listFights(),
  "fight.fightDetails": () => out.fight.fightDetails(3),
  "fight.joinFight": () => out.fight.joinFight(3, 38),
  "fight.showCell": () => out.fight.showCell(284),
  "fight.showChallengeTarget": () => out.fight.showChallengeTarget(3),
  "fight.attackCollector": () => out.fight.attackCollector(-10000),
  "basic.switchCharacter": () => out.basic.switchCharacter(),
  "basic.closeDocument": () => out.basic.closeDocument(),
  "login.switchTicket": () => out.login.switchTicket("SW7_1_ab"),
  "hud.boostStat": () => out.hud.boostStat(10, 3),
  "hud.upgradeSpell": () => out.hud.upgradeSpell(141),
  "hud.downgradeSpell": () => out.hud.downgradeSpell(141),
  "hud.forgetSpell": () => out.hud.forgetSpell(141),
  "hud.partyInvite": () => out.hud.partyInvite("Dcuno"),
  "hud.partyAccept": () => out.hud.partyAccept(),
  "hud.partyRefuse": () => out.hud.partyRefuse(),
  "hud.partyLeave": () => out.hud.partyLeave(),
  "hud.partyKick": () => out.hud.partyKick(38),
  "hud.partyFollow": () => out.hud.partyFollow(38, true),
  "hud.partyFollowAll": () => out.hud.partyFollowAll(38, false),
  "hud.partyLocate": () => out.hud.partyLocate(),
  "demonis.autopilotCancel": () => out.demonis.autopilotCancel(),
  "demonis.fmRead": () => out.demonis.fmRead(),
  "demonis.fmAttempt": () => out.demonis.fmAttempt(UUID, 1, 100, 200, 300),
  "demonis.fmClose": () => out.demonis.fmClose(UUID),
  "demonis.achievementCommand": () =>
    out.demonis.achievementCommand({ kind: "open" }),
  "demonis.dualClassQuery": () => out.demonis.dualClassQuery(),
  "demonis.dualClassChoose": () => out.demonis.dualClassChoose(3),
  "demonis.dualClassRemove": () => out.demonis.dualClassRemove(),
  "demonis.prestige": () => out.demonis.prestige(true),
  "demonis.gladiaView": () => out.demonis.gladiaView(),
  "demonis.gladiaExit": () => out.demonis.gladiaExit(),
  "demonis.gladiaAction": () =>
    out.demonis.gladiaAction("buy", "req-12345678", 1, "x", 0),
  "heroes.teamRead": () => out.heroes.teamRead(UUID),
  "heroes.teamQuests": () => out.heroes.teamQuests(UUID, UUID, 0),
  "heroes.teamSets": () => out.heroes.teamSets(UUID),
  "heroes.teamConsumables": () => out.heroes.teamConsumables(UUID),
  "heroes.teamAction": () => out.heroes.teamAction(UUID, "follow", 1, ["a"]),
  "heroes.questReplay": () => out.heroes.questReplay("38", UUID),
  "hdv.withdraw": () => out.hdv.withdraw(5, 1),
  "dialog.talk": () => out.dialog.talk(-12),
  "dialog.answer": () => out.dialog.answer(1, 2),
  "dialog.leave": () => out.dialog.leave(),
  "friends.list": () => out.friends.list(),
  "friends.add": () => out.friends.add({ kind: "name", value: "Dcuno" }),
  "friends.remove": () =>
    out.friends.remove({ kind: "account", value: "cuenta" }),
  "friends.notify": () => out.friends.notify(true),
  "friends.enemyList": () => out.friends.enemyList(),
  "friends.enemyAdd": () =>
    out.friends.enemyAdd({ kind: "name", value: "Dcuno" }),
  "friends.enemyRemove": () =>
    out.friends.enemyRemove({ kind: "name", value: "Dcuno" }),
  "guild.boostSpell": () => out.guild.boostSpell(462),
  "guild.placeCollector": () => out.guild.placeCollector(),
};

function sampleLines(): Map<string, string> {
  const lines = new Map<string, string>();
  for (const c of EMIT_CASES) {
    const match = c.match.exec(c.sample);
    if (match === null) throw new Error(`caso sin muestra: ${c.name}`);
    const line = c.build(match);
    for (const name of c.name.split("+")) {
      lines.set(name.replace(/^out\./, ""), line);
    }
  }
  for (const [path, build] of Object.entries(MANUAL_SAMPLES)) {
    lines.set(path, build());
  }
  return lines;
}

function outPaths(): string[] {
  const paths: string[] = [];
  for (const [family, emitters] of Object.entries(out)) {
    for (const [name, emitter] of Object.entries(emitters)) {
      if (typeof emitter === "function") paths.push(`${family}.${name}`);
    }
  }
  return paths.sort();
}

describe("OUT_REGISTRY", () => {
  it("outRegistry covers every out emitter", () => {
    const registered = OUT_REGISTRY.map((e) => e.path).sort();
    expect(registered).toEqual(outPaths());
    expect(new Set(registered).size).toBe(registered.length);
  });

  it("outRegistry output starts with the declared prefix", () => {
    const lines = sampleLines();
    for (const entry of OUT_REGISTRY) {
      const line = lines.get(entry.path);
      expect(line, `sin muestra para ${entry.path}`).toBeDefined();
      // `login.credentials` son dos líneas: la segunda (la contraseña cifrada) lleva el `#1`.
      const wire =
        entry.path === "login.credentials" ? (line ?? "").split("\n")[1] : line;
      expect(wire?.startsWith(entry.prefix), `${entry.path}: ${line}`).toBe(
        true,
      );
    }
  });
});

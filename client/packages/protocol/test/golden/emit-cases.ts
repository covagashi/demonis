import type {
  GameLanguage,
  GuildBoostKey,
  GuildInfoSection,
} from "../../src/emit/index";
import { out } from "../../src/emit/index";

/**
 * Casos de reemision del test golden (convenciones en `README.md`). Un caso por emisor de T4 y
 * T5. `match` es una RegExp anclada; `build` reconstruye la linea con `out.*`. Las
 * credenciales no se reemiten (llegan redactadas: `#1<REDACTED>`).
 */
export interface EmitCase {
  /** Nombre del emisor, por ejemplo `out.game.selectCharacter`. */
  name: string;
  match: RegExp;
  build(m: RegExpExecArray): string;
  /** Linea de ejemplo que `match` reconoce y `build` reproduce (la usa el test del harness). */
  sample: string;
}

const g = (m: RegExpExecArray, i: number): string => m[i] ?? "";

// `Af` lo emiten igual login y game: un solo caso que comprueba que los dos coinciden.
function queuePosition(): string {
  const line = out.login.queuePosition();
  if (line !== out.game.queuePosition()) {
    throw new Error(
      "out.login.queuePosition y out.game.queuePosition difieren",
    );
  }
  return line;
}

export const EMIT_CASES: readonly EmitCase[] = [
  {
    name: "out.login.version",
    // Regex estricta a proposito: una generica casaria con otras lineas.
    match: /^(1\.43\.7e?)\|([a-z]{2})$/,
    build: (m) => out.login.version(g(m, 1), g(m, 2)),
    sample: "1.43.7e|es",
  },
  {
    name: "out.login.queuePosition+out.game.queuePosition",
    match: /^Af$/,
    build: queuePosition,
    sample: "Af",
  },
  {
    name: "out.login.serverList",
    match: /^Ax$/,
    build: () => out.login.serverList(),
    sample: "Ax",
  },
  {
    name: "out.login.selectServer",
    match: /^AX(-?\d+)$/,
    build: (m) => out.login.selectServer(Number(g(m, 1))),
    sample: "AX2",
  },
  {
    name: "out.game.ticket",
    match: /^AT(-?\d+)$/,
    build: (m) => out.game.ticket(Number(g(m, 1))),
    sample: "AT17",
  },
  {
    name: "out.game.regionalVersion",
    match: /^AV$/,
    build: () => out.game.regionalVersion(),
    sample: "AV",
  },
  {
    name: "out.game.language",
    match: /^Ag(es|fr|en)$/,
    build: (m) => out.game.language(g(m, 1) as GameLanguage),
    sample: "Ages",
  },
  {
    name: "out.game.characterList",
    match: /^AL$/,
    build: () => out.game.characterList(),
    sample: "AL",
  },
  {
    name: "out.game.createCharacter",
    match: /^AA([^|]+)\|(\d+)\|(\d+)\|(-?\d+)\|(-?\d+)\|(-?\d+)$/,
    build: (m) =>
      out.game.createCharacter({
        name: g(m, 1),
        classId: Number(g(m, 2)),
        sex: Number(g(m, 3)),
        colors: [Number(g(m, 4)), Number(g(m, 5)), Number(g(m, 6))],
      }),
    sample: "AADcuno|8|0|-1|-1|-1",
  },
  {
    name: "out.game.deleteCharacter",
    // La respuesta ya viaja escapada (`%20`); el emisor no la toca si no hay espacios.
    match: /^AD(\d+)\|(.*)$/,
    build: (m) => out.game.deleteCharacter(Number(g(m, 1)), g(m, 2)),
    sample: "AD38|<REDACTED>",
  },
  {
    name: "out.game.requestRandomName",
    match: /^AP$/,
    build: () => out.game.requestRandomName(),
    sample: "AP",
  },
  {
    name: "out.game.selectCharacter",
    match: /^AS(\d+)$/,
    build: (m) => out.game.selectCharacter(Number(g(m, 1))),
    sample: "AS38",
  },
  {
    name: "out.game.soulStoneSlot",
    match: /^YSS1$/,
    build: () => out.game.soulStoneSlot(),
    sample: "YSS1",
  },
  {
    name: "out.game.gameCreate",
    match: /^GC1$/,
    build: () => out.game.gameCreate(),
    sample: "GC1",
  },
  {
    name: "out.game.extraInfo",
    match: /^GI$/,
    build: () => out.game.extraInfo(),
    sample: "GI",
  },
  {
    name: "out.game.mapFull",
    match: /^GD$/,
    build: () => out.game.mapFull(),
    sample: "GD",
  },
  {
    name: "out.basic.ping",
    match: /^ping$/,
    build: () => out.basic.ping(),
    sample: "ping",
  },
  {
    name: "out.basic.qping",
    match: /^qping$/,
    build: () => out.basic.qping(),
    sample: "qping",
  },
  {
    name: "out.basic.rpong",
    match: /^rpong(.*)$/,
    build: (m) => out.basic.rpong(g(m, 1)),
    sample: "rpong123",
  },
  {
    name: "out.basic.adminCommand",
    match: /^BA(.*)$/,
    build: (m) => out.basic.adminCommand(g(m, 1)),
    sample: "BABATP 8954 145",
  },
  {
    name: "out.basic.tutorialEnd",
    // Sprint 52 (H17): `TV<lista>[|<celda>|<dir>]`.
    match: /^TV(\d)(?:\|(\d+)\|(\d+))?$/,
    build: (m) =>
      m[2] === undefined
        ? out.basic.tutorialEnd(Number(g(m, 1)))
        : out.basic.tutorialEnd(
            Number(g(m, 1)),
            Number(g(m, 2)),
            Number(g(m, 3)),
          ),
    sample: "TV0|213|7",
  },
  {
    name: "out.basic.signQuest",
    // Sprint 53 (H73): `GA034<misión>`.
    match: /^GA034(\d+)$/,
    build: (m) => out.basic.signQuest(Number(g(m, 1))),
    sample: "GA03461",
  },
  {
    name: "out.basic.date",
    match: /^BD$/,
    build: () => out.basic.date(),
    sample: "BD",
  },
  {
    name: "out.move.request",
    match: /^GA001(.*)$/,
    build: (m) => out.move.request(g(m, 1)),
    sample: "GA001dgSchj",
  },
  {
    name: "out.move.ack",
    match: /^GKK(-?\d+)$/,
    build: (m) => out.move.ack(Number(g(m, 1))),
    sample: "GKK3",
  },
  {
    name: "out.move.cancel",
    match: /^GKE(-?\d+)\|(\d+)$/,
    build: (m) => out.move.cancel(Number(g(m, 1)), Number(g(m, 2))),
    sample: "GKE3|156",
  },
  {
    name: "out.move.useObject",
    match: /^GA500(-?\d+);(-?\d+)$/,
    build: (m) => out.move.useObject(Number(g(m, 1)), Number(g(m, 2))),
    sample: "GA500297;44",
  },
  {
    name: "out.chat.say",
    match: /^BM([^|]+)\|([^|]*)\|(.*)$/,
    build: (m) => out.chat.say(g(m, 1), g(m, 2), g(m, 3)),
    sample: "BM*|hola|",
  },
  {
    name: "out.chat.channel",
    match: /^cC([+-])(.)$/u,
    build: (m) => out.chat.channel(g(m, 2), g(m, 1) === "+"),
    sample: "cC+%",
  },
  {
    name: "out.demonis.cancelAutopilot",
    match: /^YAC$/,
    build: () => out.demonis.cancelAutopilot(),
    sample: "YAC",
  },
  {
    name: "out.demonis.edgeQuery",
    match: /^YEQ$/,
    build: () => out.demonis.edgeQuery(),
    sample: "YEQ",
  },
  {
    name: "out.demonis.edgeGo",
    match: /^YED\|(gauche|droite|haut|bas)$/,
    build: (m) => {
      const dirs = {
        gauche: "left",
        droite: "right",
        haut: "top",
        bas: "bottom",
      } as const;
      return out.demonis.edgeGo(dirs[g(m, 1) as keyof typeof dirs]);
    },
    sample: "YED|haut",
  },
  {
    name: "out.demonis.autopilotTo",
    match: /^YAP\|(-?\d+)\|(-?\d+)$/,
    build: (m) => out.demonis.autopilotTo(Number(g(m, 1)), Number(g(m, 2))),
    sample: "YAP|4|-17",
  },
  {
    name: "out.demonis.attackGroup",
    match: /^YAM\|(-?\d+)$/,
    build: (m) => out.demonis.attackGroup(Number(g(m, 1))),
    sample: "YAM|-3",
  },
  {
    name: "out.demonis.heroesEnable",
    match: /^YHQE1$/,
    build: () => out.demonis.heroesEnable(),
    sample: "YHQE1",
  },
  {
    name: "out.hud.moveSpell",
    match: /^SM(-?\d+)\|(-?\d+)$/,
    build: (m) => out.hud.moveSpell(Number(g(m, 1)), Number(g(m, 2))),
    sample: "SM141|4",
  },
  {
    name: "out.hud.removeSpell",
    match: /^SR(-?\d+)$/,
    build: (m) => out.hud.removeSpell(Number(g(m, 1))),
    sample: "SR21",
  },
  {
    name: "out.zaap.use",
    match: /^WU(-?\d+)$/,
    build: (m) => out.zaap.use(Number(g(m, 1))),
    sample: "WU4263",
  },
  {
    name: "out.zaap.close",
    match: /^WV$/,
    build: () => out.zaap.close(),
    sample: "WV",
  },
  {
    name: "out.zaap.useZaapi",
    match: /^Wu(-?\d+)$/,
    build: (m) => out.zaap.useZaapi(Number(g(m, 1))),
    sample: "Wu7411",
  },
  {
    name: "out.zaap.closeZaapi",
    match: /^Wv$/,
    build: () => out.zaap.closeZaapi(),
    sample: "Wv",
  },
  {
    name: "out.job.craftRepeat",
    match: /^EMR(\d+)$/,
    build: (m) => out.job.craftRepeat(Number(g(m, 1))),
    sample: "EMR5",
  },
  {
    name: "out.job.stopRepeat",
    match: /^EMr$/,
    build: () => out.job.stopRepeat(),
    sample: "EMr",
  },
  {
    name: "out.job.replay",
    match: /^EL$/,
    build: () => out.job.replay(),
    sample: "EL",
  },
  {
    name: "out.job.options",
    match: /^JO(\d+)\|(\d+)\|(\d+)$/,
    build: (m) =>
      out.job.options(Number(g(m, 1)), Number(g(m, 2)), Number(g(m, 3))),
    sample: "JO1|5|3",
  },
  {
    name: "out.hud.setItemShortcut",
    match: /^OrA(-?\d+);(-?\d+)$/,
    build: (m) => out.hud.setItemShortcut(Number(g(m, 1)), Number(g(m, 2))),
    sample: "OrA1;517694",
  },
  {
    name: "out.hud.moveItemShortcut",
    match: /^OrM(-?\d+);(-?\d+)$/,
    build: (m) => out.hud.moveItemShortcut(Number(g(m, 1)), Number(g(m, 2))),
    sample: "OrM1;22",
  },
  {
    name: "out.hud.removeItemShortcut",
    match: /^OrR(-?\d+)$/,
    build: (m) => out.hud.removeItemShortcut(Number(g(m, 1))),
    sample: "OrR22",
  },
  {
    name: "out.fight.place",
    match: /^Gp(\d+)$/,
    build: (m) => out.fight.place(Number(g(m, 1))),
    sample: "Gp312",
  },
  {
    name: "out.fight.swap",
    match: /^Gm(-?\d+)$/,
    build: (m) => out.fight.swap(Number(g(m, 1))),
    sample: "Gm5",
  },
  {
    name: "out.fight.moveControlled",
    match: /^Gm(-?\d+);(\d+)$/,
    build: (m) => out.fight.moveControlled(Number(g(m, 1)), Number(g(m, 2))),
    sample: "Gm5;311",
  },
  {
    name: "out.fight.ready",
    match: /^GR([01])$/,
    build: (m) => out.fight.ready(g(m, 1) === "1"),
    sample: "GR1",
  },
  {
    name: "out.fight.castSpell",
    match: /^GA300(\d+);(\d+)$/,
    build: (m) => out.fight.castSpell(Number(g(m, 1)), Number(g(m, 2))),
    sample: "GA300141;311",
  },
  {
    name: "out.fight.weaponAttack",
    match: /^GA303(\d+)$/,
    build: (m) => out.fight.weaponAttack(Number(g(m, 1))),
    sample: "GA303311",
  },
  {
    name: "out.fight.pass",
    match: /^Gt$/,
    build: () => out.fight.pass(),
    sample: "Gt",
  },
  {
    name: "out.fight.leave",
    match: /^GQ$/,
    build: () => out.fight.leave(),
    sample: "GQ",
  },
  {
    name: "out.fight.kick",
    match: /^GQ(-?\d+)$/,
    build: (m) => out.fight.kick(Number(g(m, 1))),
    sample: "GQ7",
  },
  {
    name: "out.fight.challenge",
    match: /^GA900(-?\d+)$/,
    build: (m) => out.fight.challenge(Number(g(m, 1))),
    sample: "GA9007",
  },
  {
    name: "out.fight.acceptChallenge",
    match: /^GA901(-?\d+)$/,
    build: (m) => out.fight.acceptChallenge(Number(g(m, 1))),
    sample: "GA9017",
  },
  {
    name: "out.fight.refuseChallenge",
    match: /^GA902(-?\d+)$/,
    build: (m) => out.fight.refuseChallenge(Number(g(m, 1))),
    sample: "GA9027",
  },
  {
    name: "out.exchange.request",
    match: /^ER(\d+)\|(-?\d+)$/,
    build: (m) => out.exchange.request(Number(g(m, 1)), Number(g(m, 2))),
    sample: "ER1|40",
  },
  {
    name: "out.exchange.accept",
    match: /^EA$/,
    build: () => out.exchange.accept(),
    sample: "EA",
  },
  {
    name: "out.exchange.addItem",
    match: /^EMO\+(\d+)\|(\d+)$/,
    build: (m) => out.exchange.addItem(Number(g(m, 1)), Number(g(m, 2))),
    sample: "EMO+539146|5",
  },
  {
    name: "out.exchange.removeItem",
    match: /^EMO-(\d+)\|(\d+)$/,
    build: (m) => out.exchange.removeItem(Number(g(m, 1)), Number(g(m, 2))),
    sample: "EMO-539146|5",
  },
  {
    name: "out.exchange.buy",
    match: /^EB(\d+)\|(\d+)$/,
    build: (m) => out.exchange.buy(Number(g(m, 1)), Number(g(m, 2))),
    sample: "EB311|5",
  },
  {
    name: "out.exchange.sell",
    match: /^ES(\d+)\|(\d+)$/,
    build: (m) => out.exchange.sell(Number(g(m, 1)), Number(g(m, 2))),
    sample: "ES546170|3",
  },
  {
    name: "out.exchange.kamas",
    match: /^EMG(-?\d+)$/,
    build: (m) => out.exchange.kamas(Number(g(m, 1))),
    sample: "EMG-2000",
  },
  {
    name: "out.exchange.ready",
    match: /^EK$/,
    build: () => out.exchange.ready(),
    sample: "EK",
  },
  {
    name: "out.exchange.leave",
    match: /^EV$/,
    build: () => out.exchange.leave(),
    sample: "EV",
  },
  {
    name: "out.item.move",
    match: /^OM(\d+)\|(-?\d+)(?:\|(\d+))?$/,
    build: (m) =>
      out.item.move(
        Number(g(m, 1)),
        Number(g(m, 2)),
        m[3] === undefined ? undefined : Number(m[3]),
      ),
    sample: "OM543571|2",
  },
  {
    name: "out.item.destroy",
    match: /^Od(\d+)\|(\d+)$/,
    build: (m) => out.item.destroy(Number(g(m, 1)), Number(g(m, 2))),
    sample: "Od543672|2",
  },
  {
    name: "out.item.drop",
    match: /^OD(\d+)\|(\d+)$/,
    build: (m) => out.item.drop(Number(g(m, 1)), Number(g(m, 2))),
    sample: "OD543672|1",
  },
  {
    name: "out.item.use",
    match: /^OU(\d+)\|(\d*)\|(\d*)\|(\d+)$/,
    build: (m) =>
      out.item.use(
        Number(g(m, 1)),
        g(m, 2) === "" ? undefined : Number(g(m, 2)),
        g(m, 3) === "" ? undefined : Number(g(m, 3)),
        Number(g(m, 4)),
      ),
    sample: "OU543672|||1",
  },
  {
    name: "out.item.quickSetEdit",
    match: /^xE(\d+)\|(\d+)\|(.*)$/,
    build: (m) =>
      out.item.quickSetEdit(Number(g(m, 1)), Number(g(m, 2)), g(m, 3)),
    sample: "xE0|1|Prueba",
  },
  {
    name: "out.item.quickSetSave",
    match: /^xS(\d+)$/,
    build: (m) => out.item.quickSetSave(Number(g(m, 1))),
    sample: "xS0",
  },
  {
    name: "out.item.quickSetLoad",
    match: /^xL(\d+)$/,
    build: (m) => out.item.quickSetLoad(Number(g(m, 1))),
    sample: "xL0",
  },
  {
    name: "out.item.quickSetDelete",
    match: /^xD(\d+)$/,
    build: (m) => out.item.quickSetDelete(Number(g(m, 1))),
    sample: "xD0",
  },
  {
    name: "out.guild.create",
    match: /^gC(-?\d+)\|(-?\d+)\|(-?\d+)\|(-?\d+)\|(.*)$/,
    build: (m) =>
      out.guild.create({
        background: Number(g(m, 1)),
        backgroundColor: Number(g(m, 2)),
        symbol: Number(g(m, 3)),
        symbolColor: Number(g(m, 4)),
        name: g(m, 5),
      }),
    sample: "gC1|16711680|5|255|Pippoptest",
  },
  {
    name: "out.guild.closeCreate",
    match: /^gV$/,
    build: () => out.guild.closeCreate(),
    sample: "gV",
  },
  {
    name: "out.guild.info",
    match: /^gI([GMBFHTI])$/,
    build: (m) => out.guild.info(g(m, 1) as GuildInfoSection),
    sample: "gIM",
  },
  {
    name: "out.guild.invite",
    match: /^gJR(.+)$/,
    build: (m) => out.guild.invite(g(m, 1)),
    sample: "gJRDcdos",
  },
  {
    name: "out.guild.accept",
    match: /^gJK(-?\d+)$/,
    build: (m) => out.guild.accept(Number(g(m, 1))),
    sample: "gJK38",
  },
  {
    name: "out.guild.refuse",
    match: /^gJE(-?\d+)$/,
    build: (m) => out.guild.refuse(Number(g(m, 1))),
    sample: "gJE38",
  },
  {
    name: "out.guild.kick",
    match: /^gK(.+)$/,
    build: (m) => out.guild.kick(g(m, 1)),
    sample: "gKDcdos",
  },
  {
    name: "out.guild.profile",
    match: /^gP(-?\d+)\|(-?\d+)\|(-?\d+)\|(-?\d+)$/,
    build: (m) =>
      out.guild.profile(
        Number(g(m, 1)),
        Number(g(m, 2)),
        Number(g(m, 3)),
        Number(g(m, 4)),
      ),
    sample: "gP39|2|10|29694",
  },
  {
    name: "out.guild.editNote",
    match: /^gEN(.*)$/,
    build: (m) => out.guild.editNote(g(m, 1)),
    sample: "gENnota de prueba",
  },
  {
    name: "out.guild.editAnnounce",
    match: /^gEI(.*)$/,
    build: (m) => out.guild.editAnnounce(g(m, 1)),
    sample: "gEIanuncio de prueba",
  },
  {
    name: "out.guild.boost",
    match: /^gB([pxok])$/,
    build: (m) => out.guild.boost(g(m, 1) as GuildBoostKey),
    sample: "gBp",
  },
  {
    name: "out.house.code",
    match: /^KK([01])\|(\d+)$/,
    build: (m) => out.house.code(g(m, 1) === "0" ? "enter" : "set", g(m, 2)),
    sample: "KK1|12345678",
  },
  {
    name: "out.house.closeCode",
    match: /^KV$/,
    build: () => out.house.closeCode(),
    sample: "KV",
  },
  {
    name: "out.house.buy",
    match: /^hB(\d+)$/,
    build: (m) => out.house.buy(Number(g(m, 1))),
    sample: "hB1000000",
  },
  {
    name: "out.house.sell",
    match: /^hS(\d+)$/,
    build: (m) => out.house.sell(Number(g(m, 1))),
    sample: "hS2000000",
  },
  {
    name: "out.house.closeDialog",
    match: /^hV$/,
    build: () => out.house.closeDialog(),
    sample: "hV",
  },
  {
    name: "out.house.leave",
    match: /^hQ(\d+)$/,
    build: (m) => out.house.leave(Number(g(m, 1))),
    sample: "hQ38",
  },
  // Sprint 24 T4: monturas, establo y cercado.
  {
    name: "out.mount.ride",
    match: /^Rr$/,
    build: () => out.mount.ride(),
    sample: "Rr",
  },
  {
    name: "out.mount.xpShare",
    match: /^Rx(\d+)$/,
    build: (m) => out.mount.xpShare(Number(g(m, 1))),
    sample: "Rx50",
  },
  {
    name: "out.mount.rename",
    match: /^Rn(.+)$/,
    build: (m) => out.mount.rename(g(m, 1)),
    sample: "RnPippoplo",
  },
  {
    name: "out.mount.castrate",
    match: /^Rc$/,
    build: () => out.mount.castrate(),
    sample: "Rc",
  },
  {
    name: "out.mount.free",
    match: /^Rf$/,
    build: () => out.mount.free(),
    sample: "Rf",
  },
  {
    name: "out.mount.describe",
    match: /^Rd(\d+)\|(\d+)$/,
    build: (m) => out.mount.describe(-Number(g(m, 1)), Number(g(m, 2))),
    sample: "Rd6476|0",
  },
  {
    name: "out.mount.describePark",
    match: /^Rp(-?\d+)$/,
    build: (m) => out.mount.describePark(Number(g(m, 1))),
    sample: "Rp-6476",
  },
  {
    name: "out.mount.stableMove",
    match: /^Er([Ccgp])(-?\d+)$/,
    build: (m) => {
      const ops = {
        C: "fromCertificate",
        c: "toCertificate",
        g: "equip",
        p: "unequip",
      } as const;
      return out.mount.stableMove(
        ops[g(m, 1) as keyof typeof ops],
        Number(g(m, 2)),
      );
    },
    sample: "ErC558474",
  },
  {
    name: "out.mount.parkMove",
    match: /^Ef([pg])(-?\d+)$/,
    build: (m) =>
      out.mount.parkMove(
        g(m, 1) === "p" ? "toPark" : "toStable",
        Number(g(m, 2)),
      ),
    sample: "Efp-6476",
  },
  {
    name: "out.mount.buyPark",
    match: /^Rb$/,
    build: () => out.mount.buyPark(),
    sample: "Rb",
  },
  {
    name: "out.mount.sellPark",
    match: /^Rs(\d+)$/,
    build: (m) => out.mount.sellPark(Number(g(m, 1))),
    sample: "Rs500000",
  },
  {
    name: "out.mount.closePark",
    match: /^Rv$/,
    build: () => out.mount.closePark(),
    sample: "Rv",
  },
  // Sprint 25 (mercadillo). `EMO-<oferta>|<cantidad>` coincide con `out.exchange.removeItem`
  // (mismo byte), así que `out.hdv.withdraw` se prueba en `test/packets/hdv.test.ts`.
  {
    name: "out.hdv.open",
    match: /^ER(1[01])$/,
    build: (m) => out.hdv.open(g(m, 1) === "11" ? "buy" : "sell"),
    sample: "ER10",
  },
  {
    name: "out.hdv.types",
    match: /^EHT(\d+)$/,
    build: (m) => out.hdv.types(Number(g(m, 1))),
    sample: "EHT34",
  },
  {
    name: "out.hdv.lines",
    match: /^EHl(\d+)$/,
    build: (m) => out.hdv.lines(Number(g(m, 1))),
    sample: "EHl289",
  },
  {
    name: "out.hdv.price",
    match: /^EHP(\d+)$/,
    build: (m) => out.hdv.price(Number(g(m, 1))),
    sample: "EHP289",
  },
  {
    name: "out.hdv.buy",
    match: /^EHB(\d+)\|([123])\|([1-9]\d*)$/,
    build: (m) =>
      out.hdv.buy(
        Number(g(m, 1)),
        [1, 10, 100][Number(g(m, 2)) - 1] ?? 0,
        Number(g(m, 3)),
      ),
    sample: "EHB0|1|5",
  },
  {
    name: "out.hdv.search",
    match: /^EHS(\d+)\|(\d+)$/,
    build: (m) => out.hdv.search(Number(g(m, 1)), Number(g(m, 2))),
    sample: "EHS34|289",
  },
  {
    name: "out.hdv.sell",
    match: /^EMO\+(\d+)\|([123])\|([1-9]\d*)$/,
    build: (m) =>
      out.hdv.sell(
        Number(g(m, 1)),
        [1, 10, 100][Number(g(m, 2)) - 1] ?? 0,
        Number(g(m, 3)),
      ),
    sample: "EMO+563729|3|1000",
  },
  {
    name: "out.hdv.history",
    match: /^YHV\|(\d{1,12})\|(\d{1,4}|10000)$/,
    build: (m) => out.hdv.history(Number(g(m, 1)), Number(g(m, 2))),
    sample: "YHV|1|0",
  },
  {
    name: "out.hdv.sales",
    match:
      /^YHM\|(\d{1,12})\|H\|([0-9]|[1-7][0-9]|8[0-3])\|(1|7|30)\|(\d{1,3}|1000)\|([^|]*)$/,
    build: (m) =>
      out.hdv.sales(
        Number(g(m, 1)),
        Number(g(m, 2)),
        Number(g(m, 3)),
        Number(g(m, 4)),
        decodeURIComponent(g(m, 5)),
      ),
    sample: "YHM|2|H|0|1|0|Bl%C3%A9",
  },
  {
    name: "out.hdv.market",
    match: /^YHM\|(\d{1,12})\|M\|(\d+)\|(1|7|30)\|([012])$/,
    build: (m) =>
      out.hdv.market(
        Number(g(m, 1)),
        Number(g(m, 2)),
        Number(g(m, 3)),
        Number(g(m, 4)),
      ),
    sample: "YHM|6|M|289|1|0",
  },
  {
    name: "out.hdv.itemSet",
    match: /^YIS\|(\d{1,12})\|(\d+)$/,
    build: (m) => out.hdv.itemSet(Number(g(m, 1)), Number(g(m, 2))),
    sample: "YIS|1|2475",
  },
  // Sprint 29 T2: diario de misiones.
  {
    name: "out.quest.list",
    match: /^QL$/,
    build: () => out.quest.list(),
    sample: "QL",
  },
  {
    name: "out.quest.detail",
    match: /^QS(\d{1,9})$/,
    build: (m) => out.quest.detail(Number(g(m, 1))),
    sample: "QS613",
  },
  {
    name: "out.league.info",
    match: /^YKZ\|I$/,
    build: () => out.league.info(),
    sample: "YKZ|I",
  },
  {
    name: "out.league.join",
    match: /^YKZ\|J$/,
    build: () => out.league.join(),
    sample: "YKZ|J",
  },
  {
    name: "out.league.leave",
    match: /^YKZ\|Q$/,
    build: () => out.league.leave(),
    sample: "YKZ|Q",
  },
  {
    name: "out.league.configure",
    match: /^YKZ\|C\|([adr])\|(\d*(?:,\d+){0,2})$/,
    build: (m) =>
      out.league.configure(
        g(m, 1) as "a" | "d" | "r",
        g(m, 2) === "" ? [] : g(m, 2).split(",").map(Number),
      ),
    sample: "YKZ|C|a|141,161",
  },
  {
    name: "out.league.ranking",
    match: /^YKZ\|T\|([gdc])\|(\d*)\|(\d+)$/,
    build: (m) =>
      out.league.ranking(
        g(m, 1) as "g" | "d" | "c",
        g(m, 2) === "" ? null : Number(g(m, 2)),
        Number(g(m, 3)),
      ),
    sample: "YKZ|T|d|2|0",
  },
  {
    name: "out.league.profile",
    match: /^YKZ\|P\|(\d{1,9})$/,
    build: (m) => out.league.profile(Number(g(m, 1))),
    sample: "YKZ|P|412",
  },
];

/** Todos los casos cuya regex casa con `line` (mas de uno = `EMIT_CASES` solapados). */
export function matchEmitCases(
  line: string,
): { emitCase: EmitCase; match: RegExpExecArray }[] {
  const found: { emitCase: EmitCase; match: RegExpExecArray }[] = [];
  for (const emitCase of EMIT_CASES) {
    const match = emitCase.match.exec(line);
    if (match !== null) found.push({ emitCase, match });
  }
  return found;
}

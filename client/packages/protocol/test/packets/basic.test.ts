import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

describe("basic packets", () => {
  it("parses BN", () => {
    expect(parse("BN")).toEqual({ kind: "basic.noop", text: "" });
    expect(parse("BNChangement de Classe - Classe invalide")).toEqual({
      kind: "basic.noop",
      text: "Changement de Classe - Classe invalide",
    });
  });

  it("parses HS and emits the switch lines", () => {
    // `GameClient.java:599-611`: "SW" + cuenta + "_" + ms + "_" + UUID sin guiones.
    expect(parse("HSSW17_1762700000000_0a1b2c3d4e5f")).toEqual({
      kind: "basic.switchTicket",
      ticket: "SW17_1762700000000_0a1b2c3d4e5f",
    });
    expect(parse("HSbad|ticket")).toMatchObject({ kind: "malformed" });
    expect(out.basic.switchCharacter()).toBe("HS");
    expect(out.login.switchTicket("SW17_1_ab")).toBe("#S\nSW17_1_ab");
    expect(() => out.login.switchTicket("x\ny")).toThrow(RangeError);
    expect(out.basic.emote(1)).toBe("eU1");
    // SF+ / SF- (Dopeul): ventana de olvidar un hechizo.
    expect(parse("SF+")).toEqual({ kind: "spell.forget", open: true });
    expect(parse("SF-")).toEqual({ kind: "spell.forget", open: false });
    expect(out.hud.forgetSpell(141)).toBe("SF141");
    expect(out.hud.forgetSpell(-1)).toBe("SF-1");
    // dCK / dV: documentos.
    expect(parse("dCK139_0612131303")).toEqual({
      kind: "document.open",
      key: "139_0612131303",
    });
    expect(parse("dV")).toEqual({ kind: "document.close" });
    expect(out.basic.closeDocument()).toBe("dV");
    // Go: opciones de pelea.
    expect(parse("Go+A38")).toEqual({
      kind: "fight.option",
      option: "lock",
      on: true,
      leaderId: 38,
    });
    expect(parse("Go-S38")).toMatchObject({ option: "spectators", on: false });
    expect(out.fight.toggleOption("partyOnly")).toBe("fP");
    expect(out.fight.toggleOption("spectators")).toBe("fS");
    // fL / fD / GA903: peleas del mapa.
    expect(parse("fL")).toEqual({ kind: "fight.list", fights: [] });
    expect(parse("fL3;-1;0,2;1,0,3|4;1762700000000;0,0,1;0,0,1")).toEqual({
      kind: "fight.list",
      fights: [
        {
          id: 3,
          startedAt: null,
          teams: [
            { type: 0, alignment: null, count: 2 },
            { type: 1, alignment: 0, count: 3 },
          ],
        },
        {
          id: 4,
          startedAt: 1762700000000,
          teams: [
            { type: 0, alignment: 0, count: 1 },
            { type: 0, alignment: 0, count: 1 },
          ],
        },
      ],
    });
    expect(parse("fD3|Dcuno~200;Dcdos~5;|Jalató~12;")).toEqual({
      kind: "fight.details",
      id: 3,
      teams: [
        [
          { name: "Dcuno", level: 200 },
          { name: "Dcdos", level: 5 },
        ],
        [{ name: "Jalató", level: 12 }],
      ],
    });
    expect(out.fight.joinFight(3)).toBe("GA9033");
    expect(out.fight.joinFight(3, 38)).toBe("GA9033;38");
    // Ag1 / AG: regalos de la cuenta.
    expect(
      parse(
        "Ag1|2475|Cadeau Dofus| Voilà un joli cadeau ! |DOFUS|1~9ab~1~~76#5#a#0#1d6+4;1~1d4~a~~",
      ),
    ).toEqual({
      kind: "account.gifts",
      title: "Cadeau Dofus",
      text: "Voilà un joli cadeau !",
      gifts: [
        { templateId: 0x9ab, quantity: 1 },
        { templateId: 0x1d4, quantity: 10 },
      ],
    });
    expect(parse("AG")).toEqual({ kind: "account.giftDone" });
    expect(out.game.attributeGift(2475, 38)).toBe("AG2475|38");
    // Mercantes: EL de tipo 4 y 6, Eq.
    const merchantCtx = { ...DEFAULT_PARSE_CONTEXT, exchangeType: 4 };
    expect(
      parseServer(
        "EL120;3;311;;50;0|121;1;2475;76#5#a#0#1d6+4;9000;1",
        merchantCtx,
      ),
    ).toMatchObject({
      kind: "exchange.list",
      merchant: [
        { guid: 120, quantity: 3, templateId: 311, effects: "", price: 50 },
        { guid: 121, quantity: 1, templateId: 2475, price: 9000 },
      ],
    });
    expect(parse("Eq1|1|125")).toEqual({
      kind: "exchange.merchantTax",
      tax: 125,
    });
    expect(out.exchange.sellInStore(120, 3, 50)).toBe("EMO+120|3|50");
  });

  it("parses pong", () => {
    expect(parse("pong")).toEqual({ kind: "basic.pong", quick: false });
  });

  it("parses qpong", () => {
    expect(parse("qpong")).toEqual({ kind: "basic.pong", quick: true });
  });

  it("parses rping", () => {
    expect(parse("rping123")).toEqual({ kind: "basic.rping", payload: "123" });
  });

  it("parses BAT", () => {
    expect(parse("BAT0|0||Le joueur Dcuno a ete teleporte.")).toEqual({
      kind: "basic.console",
      level: 0,
      text: "Le joueur Dcuno a ete teleporte.",
    });
    expect(parse("BAT2|0||ok")).toMatchObject({ level: 2, text: "ok" });
    expect(parse("BAT1|1||x").kind).toBe("malformed");
  });

  it("parses BAT message containing a pipe", () => {
    expect(parse("BAT0|0||a|b||c")).toEqual({
      kind: "basic.console",
      level: 0,
      text: "a|b||c",
    });
  });

  it("emits ping and qping", () => {
    expect(out.basic.ping()).toBe("ping");
    expect(out.basic.qping()).toBe("qping");
  });

  it("emits rpong", () => {
    expect(out.basic.rpong("123")).toBe("rpong123");
    expect(out.basic.rpong("")).toBe("rpong");
  });

  it("emits adminCommand", () => {
    expect(out.basic.adminCommand("BATP 8954 145")).toBe("BABATP 8954 145");
    expect(out.basic.adminCommand("")).toBe("BA");
  });
  it("parses BT", () => {
    // 02-game/src/game/GameClient.java:2260: `BT` + (Date.getTime() + 3600000).
    expect(parse("BT1702092600000")).toEqual({
      kind: "basic.serverTime",
      ms: 1702092600000,
    });
    expect(parse("BT").kind).toBe("malformed");
    expect(parse("BTabc").kind).toBe("malformed");
  });

  it("parses BD", () => {
    // 02-game/src/game/GameClient.java:2259: año, mes de 0 a 11 y día.
    expect(parse("BD2026|9|27")).toEqual({
      kind: "basic.date",
      year: 2026,
      month: 9,
      day: 27,
    });
    expect(parse("BD2026|9").kind).toBe("malformed");
  });

  it("emits BD", () => {
    expect(out.basic.date()).toBe("BD");
  });
});

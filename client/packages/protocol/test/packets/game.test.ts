import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

describe("game entry packets", () => {
  it("parses HG", () => {
    expect(parse("HG")).toEqual({ kind: "game.hello" });
  });

  it("parses ATK", () => {
    expect(parse("ATK0")).toEqual({
      kind: "account.ticketAccepted",
      encrypted: false,
    });
    expect(Object.hasOwn(parse("ATK0"), "key")).toBe(false);
    expect(parse("ATK18fd8ad4a38cdd0432248a76f8f148ceb")).toEqual({
      kind: "account.ticketAccepted",
      encrypted: true,
      key: "8fd8ad4a38cdd0432248a76f8f148ceb",
    });
    expect(parse("ATK").kind).toBe("malformed");
  });

  it("parses ATE", () => {
    expect(parse("ATE")).toEqual({ kind: "account.ticketRejected" });
  });

  it("parses ATEi (límite de cuentas por IP de Pippop)", () => {
    expect(parse("ATEi")).toEqual({
      kind: "account.ticketRejected",
      reason: "ipLimit",
    });
    expect(parse("ATEx").kind).toBe("malformed");
  });

  it("parses AV", () => {
    expect(parse("AV0")).toEqual({
      kind: "account.regionalVersion",
      version: 0,
    });
    expect(parse("AVx").kind).toBe("malformed");
  });

  it("emits ticket", () => {
    expect(out.game.ticket(17)).toBe("AT17");
    expect(() => out.game.ticket(1.5)).toThrow(RangeError);
  });

  it("emits regionalVersion", () => {
    expect(out.game.regionalVersion()).toBe("AV");
  });

  it("emits language", () => {
    expect(out.game.language("es")).toBe("Ages");
    expect(out.game.language("fr")).toBe("Agfr");
    expect(out.game.language("en")).toBe("Agen");
  });

  it("emits characterList", () => {
    expect(out.game.characterList()).toBe("AL");
  });

  it("emits queuePosition", () => {
    expect(out.game.queuePosition()).toBe("Af");
  });

  it("emits createCharacter", () => {
    expect(
      out.game.createCharacter({
        name: "Dcuno",
        classId: 8,
        sex: 0,
        colors: [-1, -1, -1],
      }),
    ).toBe("AADcuno|8|0|-1|-1|-1");
    expect(
      out.game.createCharacter({
        name: "Ana",
        classId: 1,
        sex: 1,
        colors: [16711680, 255, 0],
      }),
    ).toBe("AAAna|1|1|16711680|255|0");
    expect(() =>
      out.game.createCharacter({
        name: "Ana",
        classId: 1.5,
        sex: 1,
        colors: [0, 0, 0],
      }),
    ).toThrow(RangeError);
  });

  it("emits requestRandomName", () => {
    expect(out.game.requestRandomName()).toBe("AP");
  });

  it("emits deleteCharacter", () => {
    expect(out.game.deleteCharacter(38, "")).toBe("AD38|");
    expect(out.game.deleteCharacter(38, "mi respuesta")).toBe(
      "AD38|mi%20respuesta",
    );
    expect(out.game.deleteCharacter(38, "a|b\r\nc\0d")).toBe("AD38|abcd");
    expect(() => out.game.deleteCharacter(Number.NaN, "x")).toThrow(RangeError);
  });

  it("emits selectCharacter", () => {
    expect(out.game.selectCharacter(38)).toBe("AS38");
    expect(() => out.game.selectCharacter(0.5)).toThrow(RangeError);
  });

  it("emits soulStoneSlot", () => {
    expect(out.game.soulStoneSlot()).toBe("YSS1");
  });

  it("emits gameCreate", () => {
    expect(out.game.gameCreate()).toBe("GC1");
  });

  it("emits extraInfo", () => {
    const line = out.game.extraInfo();
    expect(line).toBe("GI");
    expect(/^[\x20-\x7e]+$/.test(line)).toBe(true);
  });

  it("emits mapFull", () => {
    expect(out.game.mapFull()).toBe("GD");
  });
});

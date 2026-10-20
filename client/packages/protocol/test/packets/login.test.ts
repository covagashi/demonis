import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseServer, type ServerPacket } from "../../src/registry";

const KEY = "abcdefghijklmnopqrstuvwxyzabcdef";
const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

describe("login packets", () => {
  it("parses HC", () => {
    expect(parse(`HC${KEY}`)).toEqual({ kind: "login.hello", key: KEY });
    expect(parse("HC").kind).toBe("malformed");
  });

  it("parses AlK", () => {
    expect(parse("AlK1")).toEqual({ kind: "login.ok", isGm: true });
    expect(parse("AlK0")).toEqual({ kind: "login.ok", isGm: false });
    expect(parse("AlK2").kind).toBe("malformed");
    expect(parse("AlK").kind).toBe("malformed");
  });

  it("parses AlE", () => {
    expect(parse("AlEf")).toEqual({ kind: "login.error", code: "f" });
    expect(parse("AlEw")).toEqual({ kind: "login.error", code: "w" });
    expect(parse("AlE").kind).toBe("malformed");
  });

  it("parses AlE with version", () => {
    const p = parse("AlEv1.43.7");
    expect(p).toEqual({ kind: "login.error", code: "v", version: "1.43.7" });
    expect(parse("AlEv").kind).toBe("malformed");
  });

  it("parses AlE with temporary ban", () => {
    const p = parse("AlEk0|2|15");
    expect(p).toEqual({
      kind: "login.error",
      code: "k",
      ban: { days: 0, hours: 2, minutes: 15 },
    });
    expect(Object.hasOwn(parse("AlEf"), "ban")).toBe(false);
    expect(parse("AlEk0|2").kind).toBe("malformed");
    expect(parse("AlEk0|x|15").kind).toBe("malformed");
  });

  it("login prefixes AlK and AlE do not collide", () => {
    expect(parse("AlK1").kind).toBe("login.ok");
    expect(parse("AlEb").kind).toBe("login.error");
    // El prefijo es sensible a mayusculas: ALK (game) es otra familia.
    expect(parse("ALK86400000|0").kind).toBe("char.list");
  });

  it("parses Af", () => {
    expect(parse("Af0|0|0|1|-1")).toEqual({
      kind: "login.queue",
      position: 0,
      totalSubscribers: 0,
      totalNonSubscribers: 0,
      button: 1,
      serverId: -1,
    });
    expect(parse("Af1|1|1|1|2")).toMatchObject({
      kind: "login.queue",
      serverId: 2,
    });
    expect(parse("Af1|1|1").kind).toBe("malformed");
  });

  it("parses Ad", () => {
    expect(parse("AdDctest1")).toEqual({
      kind: "account.nickname",
      nickname: "Dctest1",
    });
  });

  it("parses Ac", () => {
    expect(parse("Ac0")).toEqual({ kind: "account.community", id: 0 });
    expect(parse("Acx").kind).toBe("malformed");
  });

  it("parses AH", () => {
    expect(parse("AH2;1;110;1")).toEqual({
      kind: "login.servers",
      servers: [{ id: 2, state: 1, completion: 110, canLog: true }],
    });
    expect(parse("AH2;1;110;1|3;0;110;0")).toEqual({
      kind: "login.servers",
      servers: [
        { id: 2, state: 1, completion: 110, canLog: true },
        { id: 3, state: 0, completion: 110, canLog: false },
      ],
    });
  });

  it("parses AH without entries", () => {
    expect(parse("AH")).toEqual({ kind: "login.servers", servers: [] });
    expect(parse("AH2;1;110").kind).toBe("malformed");
  });

  it("parses AQ", () => {
    expect(parse("AQDELETE?")).toEqual({
      kind: "account.secretQuestion",
      question: "DELETE?",
    });
    expect(parse("AQa+b%20c|d")).toEqual({
      kind: "account.secretQuestion",
      question: "a+b%20c|d",
    });
  });

  it("parses APK", () => {
    expect(parse("APKAeren")).toEqual({
      kind: "account.randomName",
      name: "Aeren",
    });
    expect(parse("APK").kind).toBe("malformed");
  });

  it("parses AxK", () => {
    expect(parse("AxK0|2,1")).toEqual({
      kind: "login.serverCharacters",
      subscriptionMs: 0,
      servers: [{ id: 2, characters: 1 }],
    });
    expect(parse("AxK86400000")).toEqual({
      kind: "login.serverCharacters",
      subscriptionMs: 86400000,
      servers: [],
    });
    expect(parse("AxK0|2").kind).toBe("malformed");
  });

  it("parses AXE", () => {
    expect(parse("AXEd")).toEqual({
      kind: "login.serverError",
      code: "d",
      servers: [],
    });
    expect(parse("AXEr")).toEqual({
      kind: "login.serverError",
      code: "r",
      servers: [],
    });
    expect(parse("AXE").kind).toBe("malformed");
  });

  it("parses AXEf with free servers", () => {
    expect(parse("AXEf2|")).toEqual({
      kind: "login.serverError",
      code: "f",
      servers: [2],
    });
    expect(parse("AXEf2|5|")).toMatchObject({ servers: [2, 5] });
    expect(parse("AXEf")).toMatchObject({ code: "f", servers: [] });
  });

  it("parses AYK", () => {
    expect(parse("AYK127.0.0.1:15555;17")).toEqual({
      kind: "login.gameServer",
      host: "127.0.0.1",
      port: 15555,
      ticket: "17",
    });
    expect(parse("AYK127.0.0.1:15555;").kind).toBe("malformed");
    expect(parse("AYK127.0.0.1;17").kind).toBe("malformed");
  });

  it("emits version", () => {
    expect(out.login.version()).toBe("1.43.7e|es");
    expect(out.login.version("1.43.7", "fr")).toBe("1.43.7|fr");
  });

  it("emits credentials", () => {
    expect(out.login.credentials("admin", "admin", KEY)).toBe(
      "admin\n#1NIOMPWQTRZ",
    );
  });

  it("emits queuePosition", () => {
    expect(out.login.queuePosition()).toBe("Af");
  });

  it("emits serverList", () => {
    expect(out.login.serverList()).toBe("Ax");
  });

  it("emits selectServer", () => {
    expect(out.login.selectServer(2)).toBe("AX2");
  });

  it("emits nickname raw", () => {
    expect(out.login.nickname("Dcuno")).toBe("Dcuno");
    expect(out.login.nickname("Ñandú Rojo")).toBe("Ñandú Rojo");
    for (const bad of ["", "a|b", "a\nb", "a\rb", "a\0b"]) {
      expect(() => out.login.nickname(bad), JSON.stringify(bad)).toThrow(
        RangeError,
      );
    }
  });

  it("rejects a non integer id", () => {
    expect(() => out.login.selectServer(1.5)).toThrow(RangeError);
    expect(() => out.login.selectServer(Number.NaN)).toThrow(RangeError);
  });
});

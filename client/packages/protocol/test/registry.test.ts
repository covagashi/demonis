import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../src/context";
import { fail } from "../src/fields";
import {
  createPacketParser,
  PACKET_TABLE,
  type PacketEntry,
} from "../src/registry";

const ctx = DEFAULT_PARSE_CONTEXT;

// Entradas de prueba: los kinds son reales, los parsers son falsos.
const okEntry: PacketEntry<"login.ok"> = {
  prefix: "AlK",
  kind: "login.ok",
  source: "test",
  parse: (line) => ({ kind: "login.ok", isGm: line === "AlK1" }),
};
const errorEntry: PacketEntry<"login.error"> = {
  prefix: "AlE",
  kind: "login.error",
  source: "test",
  parse: (line) => ({ kind: "login.error", code: line.slice(3, 4) }),
};

describe("registry", () => {
  it("registry rejects duplicate prefixes", () => {
    const twin: PacketEntry<"login.hello"> = {
      prefix: "AlK",
      kind: "login.hello",
      source: "test",
      parse: () => ({ kind: "login.hello", key: "x" }),
    };
    expect(() => createPacketParser([okEntry, twin])).toThrow(
      /prefijo duplicado "AlK"/,
    );
    expect(new Set(PACKET_TABLE.map((e) => e.prefix)).size).toBe(
      PACKET_TABLE.length,
    );
  });

  it("parseServer returns unknown for an empty table", () => {
    const parse = createPacketParser([]);
    expect(parse("HCabcdefghijklmnopqrstuvwxyzabcdef", ctx)).toEqual({
      kind: "unknown",
      raw: "HCabcdefghijklmnopqrstuvwxyzabcdef",
    });
    expect(parse("", ctx)).toEqual({ kind: "unknown", raw: "" });
  });

  it("parseServer dispatches by the longest prefix, case sensitive", () => {
    const shortEntry: PacketEntry<"account.nickname"> = {
      prefix: "Al",
      kind: "account.nickname",
      source: "test",
      parse: (line) => ({ kind: "account.nickname", nickname: line.slice(2) }),
    };
    const parse = createPacketParser([shortEntry, okEntry, errorEntry]);
    expect(parse("AlK1", ctx)).toEqual({ kind: "login.ok", isGm: true });
    expect(parse("AlEf", ctx)).toEqual({ kind: "login.error", code: "f" });
    expect(parse("Alx", ctx)).toEqual({
      kind: "account.nickname",
      nickname: "x",
    });
    expect(parse("alK1", ctx)).toEqual({ kind: "unknown", raw: "alK1" });
  });

  it("parseServer turns a throwing parser into malformed", () => {
    const broken: PacketEntry<"login.ok"> = {
      ...okEntry,
      parse: () => fail("AlK.isGm: se esperaba 0 o 1"),
    };
    const parse = createPacketParser([broken]);
    expect(parse("AlK7", ctx)).toEqual({
      kind: "malformed",
      raw: "AlK7",
      prefix: "AlK",
      error: "AlK.isGm: se esperaba 0 o 1",
    });
  });

  it("parseServer flags an undeclared kind as malformed", () => {
    const liar: PacketEntry<"login.ok"> = {
      ...okEntry,
      parse: () => ({ kind: "login.hello", key: "x" }),
    };
    const withAlso: PacketEntry<"login.ok"> = {
      ...okEntry,
      also: ["login.hello"],
      parse: () => ({ kind: "login.hello", key: "x" }),
    };
    const result = createPacketParser([liar])("AlK1", ctx);
    expect(result.kind).toBe("malformed");
    expect(createPacketParser([withAlso])("AlK1", ctx)).toEqual({
      kind: "login.hello",
      key: "x",
    });
  });

  it("registry rejects empty prefixes and reserved kinds", () => {
    expect(() => createPacketParser([{ ...okEntry, prefix: "" }])).toThrow(
      /prefijo vacio/,
    );
    const reserved = { ...okEntry, kind: "unknown" } as unknown as PacketEntry;
    expect(() => createPacketParser([reserved])).toThrow(/kind reservado/);
  });
});

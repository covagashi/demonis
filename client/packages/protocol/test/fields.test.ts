import { describe, expect, it } from "vitest";

import {
  at,
  color,
  flag,
  hex,
  int,
  matchOrFail,
  nonEmpty,
  PacketFormatError,
  rest,
  splitAtLeast,
  splitExact,
} from "../src/fields";

describe("fields", () => {
  it("int parses signed decimals and rejects the rest", () => {
    expect(int("86400000", "x")).toBe(86400000);
    expect(int("-1", "x")).toBe(-1);
    expect(() => int("", "x")).toThrow(PacketFormatError);
    expect(() => int("1.5", "x")).toThrow(PacketFormatError);
    expect(() => int(" 1", "x")).toThrow(PacketFormatError);
    expect(() => int(undefined, "x")).toThrow(/falta el campo/);
    expect(() => int("99999999999999999999", "x")).toThrow(/fuera de rango/);
  });

  it("hex and color parse Java hex strings", () => {
    expect(hex("1a", "x")).toBe(26);
    expect(hex("FF", "x")).toBe(255);
    expect(() => hex("-1", "x")).toThrow(PacketFormatError);
    expect(color("-1", "x")).toBe(-1);
    expect(color("f95c05", "x")).toBe(0xf95c05);
  });

  it("flag accepts only 0 and 1", () => {
    expect(flag("1", "x")).toBe(true);
    expect(flag("0", "x")).toBe(false);
    expect(() => flag("2", "x")).toThrow(PacketFormatError);
  });

  it("rest, nonEmpty and at", () => {
    expect(rest("AlEf", "AlE")).toBe("f");
    expect(() => rest("AlEf", "AlK")).toThrow(PacketFormatError);
    expect(nonEmpty("a", "x")).toBe("a");
    expect(() => nonEmpty("", "x")).toThrow(/vacio/);
    expect(at(["a", "b"], 1, "x")).toBe("b");
    expect(() => at(["a"], 3, "x")).toThrow(/x\[3\]/);
  });

  it("splitExact and splitAtLeast check the field count", () => {
    const [a, b, c] = splitExact("1|2|3", "|", 3, "x");
    expect([a, b, c]).toEqual(["1", "2", "3"]);
    expect(() => splitExact("1|2", "|", 3, "x")).toThrow(/3 campos/);
    expect(splitAtLeast("1;2;3;4", ";", 2, "x")).toEqual(["1", "2", "3", "4"]);
    expect(() => splitAtLeast("1", ";", 2, "x")).toThrow(/al menos 2/);
  });

  it("matchOrFail returns the match or throws", () => {
    expect(matchOrFail(/^BAT(\d)\|0\|\|(.*)$/, "BAT0|0||a|b", "BAT")[2]).toBe(
      "a|b",
    );
    expect(() => matchOrFail(/^x$/, "y", "BAT")).toThrow(PacketFormatError);
  });
});

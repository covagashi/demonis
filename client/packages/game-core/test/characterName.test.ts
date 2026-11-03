import { describe, expect, it } from "vitest";

import { validateCharacterName } from "../src/rules/characterName";

// Reglas exactas del servidor: 02-game/src/game/GameClient.java:1893-1932.
describe("validateCharacterName", () => {
  it('validateCharacterName: accepts "aeren" and "bou-ftou"', () => {
    expect(validateCharacterName("aeren")).toEqual({ ok: true });
    expect(validateCharacterName("bou-ftou")).toEqual({ ok: true });
  });

  it('validateCharacterName: rejects "aa-a" as tripleLetter', () => {
    expect(validateCharacterName("aa-a")).toEqual({
      ok: false,
      reason: "tripleLetter",
    });
    expect(validateCharacterName("aaa")).toEqual({
      ok: false,
      reason: "tripleLetter",
    });
    expect(validateCharacterName("aabaa")).toEqual({ ok: true });
  });

  it('validateCharacterName: rejects "ab" as length', () => {
    expect(validateCharacterName("ab")).toEqual({
      ok: false,
      reason: "length",
    });
    expect(validateCharacterName("")).toEqual({ ok: false, reason: "length" });
    expect(validateCharacterName("a".repeat(21))).toEqual({
      ok: false,
      reason: "length",
    });
    expect(validateCharacterName("abcabc".repeat(3).slice(0, 20))).toEqual({
      ok: true,
    });
  });

  it('validateCharacterName: rejects "superadmin" as forbiddenWord', () => {
    for (const word of ["superadmin", "Elmodo", "putain", "tuputa", "ADMIN"]) {
      expect(validateCharacterName(word), word).toEqual({
        ok: false,
        reason: "forbiddenWord",
      });
    }
  });

  it('validateCharacterName: rejects "a-b-c" as hyphens', () => {
    expect(validateCharacterName("a-b-c")).toEqual({
      ok: false,
      reason: "hyphens",
    });
    expect(validateCharacterName("a--b")).toEqual({
      ok: false,
      reason: "hyphens",
    });
  });

  it("validateCharacterName: rejects other characters as charset", () => {
    for (const bad of ["Con Espacio", "Ñandú", "Dc1", "ab_c", "ab.c"]) {
      expect(validateCharacterName(bad), bad).toEqual({
        ok: false,
        reason: "charset",
      });
    }
  });

  it("validateCharacterName: is case-insensitive and ordered by reason", () => {
    expect(validateCharacterName("Aeren")).toEqual({ ok: true });
    // length gana a forbiddenWord; forbiddenWord a charset; charset a hyphens.
    expect(validateCharacterName("ad")).toEqual({
      ok: false,
      reason: "length",
    });
    expect(validateCharacterName("admin1")).toEqual({
      ok: false,
      reason: "forbiddenWord",
    });
    expect(validateCharacterName("a1-b-c")).toEqual({
      ok: false,
      reason: "charset",
    });
    expect(validateCharacterName("a-b-ccc")).toEqual({
      ok: false,
      reason: "hyphens",
    });
  });

  it("validateCharacterName: never throws on non-strings", () => {
    expect(validateCharacterName(5 as never)).toEqual({
      ok: false,
      reason: "length",
    });
  });
});

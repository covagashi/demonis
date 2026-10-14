import { describe, expect, it } from "vitest";

import { cryptPassword, decryptPassword } from "../src/crypt";

const KEY = "abcdefghijklmnopqrstuvwxyzabcdef";

/** PRNG mulberry32 con semilla fija. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ALPHABET = [
  ...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)),
  ..."ñáéíóú",
];

describe("crypt", () => {
  it("cryptPassword matches the research vector", () => {
    expect(cryptPassword("admin", KEY)).toBe("#1NIOMPWQTRZ");
  });

  it("decryptPassword inverts cryptPassword for 500 random passwords", () => {
    const rnd = mulberry32(0x5eed02);
    for (let n = 0; n < 500; n++) {
      const len = 3 + Math.floor(rnd() * 30); // 3..32
      let pass = "";
      for (let i = 0; i < len; i++) {
        pass += ALPHABET[Math.floor(rnd() * ALPHABET.length)];
      }
      const key = Array.from({ length: 32 }, () =>
        String.fromCharCode(97 + Math.floor(rnd() * 26)),
      ).join("");
      const enc = cryptPassword(pass, key);
      expect(enc.startsWith("#1")).toBe(true);
      expect(enc).toHaveLength(2 + 2 * len);
      expect(decryptPassword(enc, key)).toBe(pass);
    }
  });

  it("cryptPassword rejects a password longer than the key", () => {
    expect(() => cryptPassword("a".repeat(33), KEY)).toThrow(RangeError);
    expect(() => cryptPassword("a".repeat(32), KEY)).not.toThrow();
  });

  it("cryptPassword rejects char codes >= 1024", () => {
    expect(() => cryptPassword("aЀb", KEY)).toThrow(RangeError);
    expect(() => cryptPassword("aϿb", KEY)).not.toThrow();
  });
});

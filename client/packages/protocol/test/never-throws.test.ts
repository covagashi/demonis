import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../src/context";
import { PACKET_TABLE, parseServer } from "../src/registry";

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

const CHARSET = "|;,~-0123456789abcdefABCDEF\0é";
const LETTERS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

describe("parseServer fuzz", () => {
  it("parseServer never throws on 20000 random lines", () => {
    const rnd = mulberry32(0x20000);
    const pick = (text: string) => text.charAt(Math.floor(rnd() * text.length));
    const prefixes = PACKET_TABLE.map((e) => e.prefix);
    const counts: Record<string, number> = {};

    for (let n = 0; n < 20000; n++) {
      let line: string;
      if (rnd() < 0.8) {
        line = prefixes[Math.floor(rnd() * prefixes.length)] ?? "";
      } else {
        line =
          pick(LETTERS) + pick(LETTERS) + (rnd() < 0.5 ? pick(LETTERS) : "");
      }
      const tail = Math.floor(rnd() * 61);
      for (let i = 0; i < tail; i++) line += pick(CHARSET);

      const packet = parseServer(line, DEFAULT_PARSE_CONTEXT);
      expect(typeof packet.kind).toBe("string");
      if (packet.kind === "malformed") {
        expect(packet.raw).toBe(line);
        expect(prefixes).toContain(packet.prefix);
      }
      if (packet.kind === "unknown") expect(packet.raw).toBe(line);
      JSON.stringify(packet);
      counts[packet.kind] = (counts[packet.kind] ?? 0) + 1;
    }

    // El fuzz ejercita los parsers: hay paquetes bien formados y mal formados.
    expect(counts.malformed ?? 0).toBeGreaterThan(0);
    const parsed = Object.entries(counts).filter(
      ([k]) => k !== "malformed" && k !== "unknown",
    );
    expect(parsed.length).toBeGreaterThan(5);
    // Sprint 54: con la batería entera en paralelo pasa de los 5 s por defecto.
  }, 30_000);
});

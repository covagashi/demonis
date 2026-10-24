import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

/** `ModernFmRuntime.encode`: `URLEncoder.encode(json, UTF-8)` con `+` sustituido por `%20`. */
function encodeJava(value: unknown): string {
  const json = JSON.stringify(value);
  // URLEncoder deja `*` y escapa `~`, `!`, `'`, `(`, `)`; el espacio sale como `+` y se cambia.
  const encoded = encodeURIComponent(json)
    .replace(
      /[!'()~]/g,
      (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
    )
    .replace(/%20/g, "+");
  return `YFM|${encoded.replace(/\+/g, "%20")}`;
}

const SESSION = "b3c1f0a2-1d4e-4f6a-9b7c-0123456789ab";

const COMMON = {
  raw: 0,
  tier: 0,
  label: "Commun",
  percent: 100,
  color: "#FFFFFF",
  reference: "76#1#a#0#0d0+1,7d#1#14#0#0d0+1",
};

/** `Rarity` con claves en otro orden (`Map.of`). */
const RARITY_SHUFFLED = {
  color: "#A335EE",
  reference: "76#1#b#0#0d0+1",
  percent: 110,
  label: "Épique",
  tier: 2,
  raw: 102,
};

describe("YFM parser", () => {
  it("parses YFM ready with runes and equipment", () => {
    const line = encodeJava({
      schema: 1,
      owner: 12,
      session: SESSION,
      seq: 0,
      status: "ready",
      runes: [
        { template: 1519, inventory: 5, bank: 2, effect: 118, bonus: 1 },
        { template: 1545, inventory: 0, bank: 7, effect: 118, bonus: 3 },
      ],
      equipment: [
        { guid: "4503599627370497", puit: 40, rarity: COMMON },
        { guid: "987", puit: 0, rarity: RARITY_SHUFFLED },
      ],
    });
    expect(line.startsWith("YFM|%7B%22schema%22%3A1")).toBe(true);
    expect(line).not.toContain("+");
    expect(parse(line)).toEqual({
      kind: "demonis.fm",
      owner: 12,
      session: SESSION,
      seq: 0,
      status: "ready",
      notice: null,
      runes: [
        { template: 1519, inventory: 5, bank: 2, effect: 118, bonus: 1 },
        { template: 1545, inventory: 0, bank: 7, effect: 118, bonus: 3 },
      ],
      equipment: [
        { guid: 4503599627370497, puit: 40, rarity: COMMON },
        { guid: 987, puit: 0, rarity: RARITY_SHUFFLED },
      ],
      result: null,
    });
  });

  it("parses the minimal example of the sprint", () => {
    const line =
      "YFM|%7B%22schema%22%3A1%2C%22owner%22%3A12%2C%22session%22%3A%22b3c1f0a2-1d4e-4f6a-9b7c-0123456789ab%22%2C%22seq%22%3A0%2C%22status%22%3A%22ready%22%2C%22runes%22%3A%5B%5D%2C%22equipment%22%3A%5B%5D%7D";
    expect(parse(line)).toMatchObject({
      kind: "demonis.fm",
      status: "ready",
      runes: [],
      equipment: [],
    });
  });

  it("parses YFM confirmed with object before and outcome", () => {
    const line = encodeJava({
      schema: 1,
      owner: 12,
      session: SESSION,
      seq: 3,
      status: "confirmed",
      runes: [{ template: 1519, inventory: 4, bank: 2, effect: 118, bonus: 1 }],
      equipment: [{ guid: "1001", puit: 33, rarity: COMMON }],
      object: {
        guid: "1001",
        template: 2411,
        quantity: 1,
        stats: "76#2b#0#0#0d0+43,7d#1e#0#0#0d0+30",
        puit: 33,
        rarity: COMMON,
      },
      before: {
        guid: "999",
        template: 2411,
        quantity: 2,
        stats: "76#2a#0#0#0d0+42,7d#1e#0#0#0d0+30",
        puit: 34,
        rarity: RARITY_SHUFFLED,
      },
      rune: 1519,
      effect: 118,
      outcome: "SC",
      source: "bank",
    });
    const p = parse(line);
    expect(p).toMatchObject({
      kind: "demonis.fm",
      status: "confirmed",
      seq: 3,
      notice: null,
    });
    if (p.kind !== "demonis.fm") throw new Error("kind");
    expect(p.result).toEqual({
      object: {
        guid: 1001,
        template: 2411,
        quantity: 1,
        effects: [
          { id: 0x76, p1: 0x2b, p2: 0, p3: 0, dice: "0d0+43" },
          { id: 0x7d, p1: 0x1e, p2: 0, p3: 0, dice: "0d0+30" },
        ],
        puit: 33,
        rarity: COMMON,
      },
      before: {
        guid: 999,
        template: 2411,
        quantity: 2,
        effects: [
          { id: 0x76, p1: 0x2a, p2: 0, p3: 0, dice: "0d0+42" },
          { id: 0x7d, p1: 0x1e, p2: 0, p3: 0, dice: "0d0+30" },
        ],
        puit: 34,
        rarity: RARITY_SHUFFLED,
      },
      rune: 1519,
      effect: 118,
      outcome: "SC",
      source: "bank",
    });
    // el guid de `object` puede no ser el de `before` (copia de una unidad)
    expect(p.result?.object.guid).not.toBe(p.result?.before.guid);
  });

  it("strips f186 from FM object stats", () => {
    const stats = "64#a#0#0#0d0+10,f186#66#0#0#0d0+0,7d#1#0#0#0d0+1";
    const p = parse(
      encodeJava({
        schema: 1,
        owner: 1,
        session: SESSION,
        seq: 1,
        status: "confirmed",
        runes: [],
        equipment: [],
        object: {
          guid: "5",
          template: 1,
          quantity: 1,
          stats,
          puit: 0,
          rarity: COMMON,
        },
        before: {
          guid: "5",
          template: 1,
          quantity: 1,
          stats,
          puit: 0,
          rarity: COMMON,
        },
        rune: 1519,
        effect: 118,
        outcome: "EC",
        source: "inventory",
      }),
    );
    if (p.kind !== "demonis.fm" || p.result === null) throw new Error("kind");
    for (const o of [p.result.object, p.result.before]) {
      expect(o.effects.map((e) => e.id)).toEqual([0x64, 0x7d]);
    }
  });

  it("parses YFM refused without session", () => {
    const line = encodeJava({
      status: "refused",
      notice: "Ouvrez un atelier de forgemagie.",
      owner: 12,
      schema: 1,
    });
    expect(parse(line)).toEqual({
      kind: "demonis.fm",
      owner: 12,
      session: null,
      seq: null,
      status: "refused",
      notice: "Ouvrez un atelier de forgemagie.",
      runes: null,
      equipment: null,
      result: null,
    });
  });

  it("decodes accents and %20 in notices", () => {
    const p = parse(
      encodeJava({
        schema: 1,
        owner: 1,
        session: SESSION,
        seq: 2,
        status: "uncertain",
        notice:
          "Résultat non confirmé. Ne pas relancer ; reconnectez après réconciliation.",
        runes: [],
        equipment: [],
      }),
    );
    expect(p).toMatchObject({
      status: "uncertain",
      notice:
        "Résultat non confirmé. Ne pas relancer ; reconnectez après réconciliation.",
    });
  });

  it("parses YFM with keys in any order", () => {
    const a = encodeJava({
      schema: 1,
      owner: 3,
      session: SESSION,
      seq: 1,
      status: "ready",
      runes: [],
      equipment: [{ guid: "8", puit: 1, rarity: RARITY_SHUFFLED }],
    });
    const b = encodeJava({
      equipment: [
        {
          rarity: {
            tier: 2,
            raw: 102,
            reference: RARITY_SHUFFLED.reference,
            label: "Épique",
            color: "#A335EE",
            percent: 110,
          },
          puit: 1,
          guid: "8",
        },
      ],
      runes: [],
      status: "ready",
      seq: 1,
      session: SESSION,
      owner: 3,
      schema: 1,
    });
    expect(parse(a)).toEqual(parse(b));
    expect(parse(a)).toMatchObject({ kind: "demonis.fm", owner: 3 });
  });

  it("rejects YFM with schema 2 as malformed", () => {
    const p = parse(
      encodeJava({ schema: 2, owner: 1, status: "refused", notice: "x" }),
    );
    expect(p.kind).toBe("malformed");
  });

  it("rejects bad json, bad guid and unknown status as malformed", () => {
    expect(parse("YFM|%7Bnope").kind).toBe("malformed");
    expect(parse("YFM|%E0%A4%A").kind).toBe("malformed");
    expect(
      parse(
        encodeJava({
          schema: 1,
          owner: 1,
          session: SESSION,
          seq: 0,
          status: "ready",
          runes: [],
          equipment: [
            { guid: "99999999999999999999", puit: 0, rarity: COMMON },
          ],
        }),
      ).kind,
    ).toBe("malformed");
    expect(
      parse(encodeJava({ schema: 1, owner: 1, status: "weird" })).kind,
    ).toBe("malformed");
  });
});

describe("YFM emitters", () => {
  it("fmRead emits YFM|S", () => {
    expect(out.demonis.fmRead()).toBe("YFM|S");
  });

  it("fmAttempt formats seven fields", () => {
    const line = out.demonis.fmAttempt(SESSION, 4, 1001, 1519, 0);
    expect(line).toBe(`YFM|C|${SESSION}|4|1001|1519|0`);
    expect(line.split("|")).toHaveLength(7);
    expect(out.demonis.fmAttempt(SESSION, 5, 1001, 1519, 777)).toBe(
      `YFM|C|${SESSION}|5|1001|1519|777`,
    );
    expect(out.demonis.fmAttempt(SESSION, 1, 999999999999999, 1, 0)).toContain(
      "|999999999999999|",
    );
  });

  it("fmAttempt rejects line over 250 chars", () => {
    expect(() => out.demonis.fmAttempt("a".repeat(300), 1, 1, 1, 0)).toThrow(
      RangeError,
    );
    expect(() => out.demonis.fmClose("a".repeat(300))).toThrow(RangeError);
  });

  it("fmAttempt rejects invalid numbers and tokens", () => {
    expect(() => out.demonis.fmAttempt(SESSION, -1, 1, 1, 0)).toThrow(
      RangeError,
    );
    expect(() => out.demonis.fmAttempt(SESSION, 1.5, 1, 1, 0)).toThrow(
      RangeError,
    );
    expect(() => out.demonis.fmAttempt(SESSION, 1, 10 ** 15, 1, 0)).toThrow(
      RangeError,
    );
    expect(() => out.demonis.fmAttempt(SESSION, 1, 1, Number.NaN, 0)).toThrow(
      RangeError,
    );
    expect(() => out.demonis.fmAttempt("no-es-uuid", 1, 1, 1, 0)).toThrow(
      RangeError,
    );
    expect(() =>
      out.demonis.fmAttempt(SESSION.toUpperCase(), 1, 1, 1, 0),
    ).toThrow(RangeError);
  });

  it("fmClose formats three fields", () => {
    expect(out.demonis.fmClose(SESSION)).toBe(`YFM|X|${SESSION}`);
  });
});

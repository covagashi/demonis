import { describe, expect, it } from "vitest";

import {
  ANTIFLOOD_MS,
  type OutgoingContext,
  validateOutgoing,
} from "../../src/chat/rules";
import { handleIntent } from "../../src/intents/index";
import { worldState } from "../helpers";

const base: OutgoingContext = {
  channel: "*",
  text: "hola",
  items: [],
  now: 100_000,
  lastSent: {},
  level: 50,
  hasParty: true,
  hasGuild: true,
  aligned: true,
};
const check = (over: Partial<OutgoingContext>) =>
  validateOutgoing({ ...base, ...over });

describe("validateOutgoing", () => {
  it("rejects pipe and too long messages", () => {
    expect(check({ text: "a|b" })).toMatchObject({
      ok: false,
      reason: "forbiddenChar",
    });
    expect(check({ text: "aùb" })).toMatchObject({ ok: false });
    expect(check({ text: "x".repeat(201) })).toMatchObject({
      ok: false,
      reason: "tooLong",
    });
    expect(check({ text: "x".repeat(200) })).toEqual({
      ok: true,
      line: `BM*|${"x".repeat(200)}|`,
    });
    expect(check({ text: "   " })).toMatchObject({
      ok: false,
      reason: "empty",
    });
  });

  it("links item names to degree-n placeholders and caps data at 1000", () => {
    const out = check({
      text: "mira [Sombrero] y [Capa]",
      items: [
        { templateId: 2411, name: "Sombrero", effects: "7d#1#2#0" },
        { templateId: 9, name: "Capa" },
      ],
    });
    expect(out).toEqual({
      ok: true,
      line: "BM*|mira °0 y °1|2411!7d#1#2#0!9!.",
    });
    const big = check({
      text: "[A]",
      items: [{ templateId: 1, name: "A", effects: "e".repeat(2000) }],
    });
    expect(big.ok && big.line.split("|")[2]?.length).toBe(999);
  });

  it("applies per channel antiflood", () => {
    expect(ANTIFLOOD_MS).toEqual({
      "*": 500,
      "^": 30_000,
      "!": 30_000,
      ":": 50_000,
      "?": 40_000,
    });
    // `:` a 10 s del anterior: faltan 40 s.
    expect(
      check({ channel: ":", now: 110_000, lastSent: { ":": 100_000 } }),
    ).toEqual({ ok: false, reason: "tooFast", retryInMs: 40_000 });
    expect(
      check({ channel: ":", now: 150_000, lastSent: { ":": 100_000 } }).ok,
    ).toBe(true);
    expect(
      check({ channel: "*", now: 100_300, lastSent: { "*": 100_000 } }),
    ).toMatchObject({ ok: false, retryInMs: 200 });
    // Cada canal lleva su propio reloj.
    expect(
      check({ channel: "?", now: 110_000, lastSent: { ":": 100_000 } }).ok,
    ).toBe(true);
    expect(
      check({ channel: "?", now: 110_000, lastSent: { "?": 100_000 } }),
    ).toMatchObject({ ok: false, retryInMs: 30_000 });
    expect(
      check({ channel: "!", now: 101_000, lastSent: { "!": 100_000 } }),
    ).toMatchObject({ ok: false, retryInMs: 29_000 });
    expect(
      check({ channel: "^", now: 101_000, lastSent: { "^": 100_000 } }),
    ).toMatchObject({ ok: false, retryInMs: 29_000 });
  });

  it("requires level, party, guild and alignment where the server does", () => {
    expect(check({ channel: "^", level: 151 })).toMatchObject({
      ok: false,
      reason: "levelTooHigh",
    });
    expect(check({ channel: "^", level: 150 }).ok).toBe(true);
    expect(check({ channel: "$", hasParty: false })).toMatchObject({
      reason: "noParty",
    });
    expect(check({ channel: "%", hasGuild: false })).toMatchObject({
      reason: "noGuild",
    });
    expect(check({ channel: "!", aligned: false })).toMatchObject({
      reason: "noAlignment",
    });
    expect(check({ channel: "$" }).ok).toBe(true);
  });

  it("sends .groupe on general and paints nothing locally", () => {
    const world = worldState();
    const state = { ...world, chat: { ...world.chat, channels: "*" } };
    const out = handleIntent(
      state,
      { type: "say", channel: "*", text: ".groupe" },
      1000,
    );
    expect(out.result).toEqual({ ok: true });
    expect(out.effects).toEqual([{ type: "send", line: "BM*|.groupe|" }]);
    expect(out.state.chat.lines).toEqual(state.chat.lines);
  });
});

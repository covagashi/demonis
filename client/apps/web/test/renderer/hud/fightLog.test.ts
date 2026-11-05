import { type ChatLine, EMPTY_LANG, type SessionState } from "@dc/game-core";
import { afterEach, describe, expect, it } from "vitest";

import {
  FIGHT_LOG_ID_BASE,
  fightLogOf,
  mergeChatLines,
  pushFightNotice,
  recordFightLog,
  resetFightLog,
} from "../../../src/renderer/hud/fightLog";

function chat(id: number, at: number): ChatLine {
  return {
    id,
    at,
    channel: "i",
    kind: "info",
    parts: [{ t: "text", v: `c${id}` }],
  };
}

function withEvents(seqs: number[]): SessionState {
  return {
    sessionId: "h1",
    actors: new Map(),
    character: null,
    fight: {
      fightKey: "h1:1:1",
      eventSeq: seqs.at(-1) ?? 0,
      events: seqs.map((seq) => ({
        seq,
        at: seq * 10,
        actorId: null,
        action: { t: "start" },
      })),
    },
  } as unknown as SessionState;
}

describe("fightLog", () => {
  afterEach(() => resetFightLog());

  it("fightLog: notices get their own ids and merge by time", () => {
    pushFightNotice("h1", "No es tu turno", 15);
    const log = fightLogOf("h1");
    expect(log).toHaveLength(1);
    expect(log[0]?.id).toBe(FIGHT_LOG_ID_BASE);
    expect(log[0]?.kind).toBe("fight");
    const merged = mergeChatLines([chat(1, 10), chat(2, 20)], log);
    expect(merged.map((l) => l.id)).toEqual([1, FIGHT_LOG_ID_BASE, 2]);
    // Memoizada por identidad.
    expect(mergeChatLines([], [])).toEqual([]);
  });

  it("fightLog: each event is recorded once per fight", () => {
    // Los hitos `start` no dan línea, pero el registro avanza su `seq`.
    expect(recordFightLog(withEvents([1, 2]), EMPTY_LANG)).toBe(true);
    expect(recordFightLog(withEvents([1, 2]), EMPTY_LANG)).toBe(false);
    expect(fightLogOf("h1")).toEqual([]);
  });
});

describe("fightLog chatFightInfo", () => {
  afterEach(() => resetFightLog());

  it("chatFightInfo off leaves only the rejection notices", () => {
    pushFightNotice("h1", "No es tu turno", 15);
    expect(fightLogOf("h1", true)).toHaveLength(1);
    expect(fightLogOf("h1", false)).toHaveLength(1);
    expect(fightLogOf("h2", false)).toEqual([]);
  });
});

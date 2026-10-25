import { out } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../src/clock";
import { CommandQueue } from "../../src/intents/commands";
import { handleIntent } from "../../src/intents/index";
import type { SessionState } from "../../src/state/types";
import { worldState } from "../helpers";

const general = (): SessionState => {
  const w = worldState();
  return { ...w, chat: { ...w.chat, channels: "*#" } };
};

describe("searchSpot", () => {
  it("searchSpot goes through command queue", () => {
    const o = handleIntent(general(), { type: "searchSpot" }, 5000);
    expect(o.result.ok).toBe(true);
    expect(o.effects).toHaveLength(1);
    const effect = o.effects[0];
    expect(effect).toMatchObject({ type: "command", text: ".fouiller" });
    if (effect?.type !== "command") throw new Error("sin comando");

    const clock = createFakeClock(1000);
    const sent: string[] = [];
    const queue = new CommandQueue({
      clock,
      send: (line) => sent.push(line),
      lastSentAt: () => undefined,
      markSent: () => {},
    });
    queue.enqueue(effect.text, { key: effect.key });
    // Formato normal de `say`: el servidor acepta `BM*|.fouiller|` (T1).
    expect(sent).toEqual([out.chat.say("*", ".fouiller", "")]);
    expect(sent[0]).toBe("BM*|.fouiller|");
  });

  it("is refused outside the world or without the general channel", () => {
    expect(
      handleIntent(worldState(), { type: "searchSpot" }, 0).result.ok,
    ).toBe(false);
    const idle = { ...general(), phase: "idle" as const };
    expect(handleIntent(idle, { type: "searchSpot" }, 0).result.ok).toBe(false);
  });
});

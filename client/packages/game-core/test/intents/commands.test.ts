import { out } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../src/clock";
import {
  COMMAND_SPACING_MS,
  CommandQueue,
  splitIdList,
} from "../../src/intents/commands";
import { handleIntent } from "../../src/intents/index";
import type { SessionState } from "../../src/state/types";
import { worldState } from "../helpers";

/** Cola con un `lastSendAt["*"]` simulado, como el de `ChatState`. */
function setup(lastSendAt?: number) {
  const clock = createFakeClock(1000);
  const sent: Array<{ at: number; line: string }> = [];
  let last = lastSendAt;
  let ready = true;
  const queue = new CommandQueue({
    clock,
    send: (line) => sent.push({ at: clock.now(), line }),
    lastSentAt: () => last,
    markSent: (at) => {
      last = at;
    },
    canSend: () => ready,
  });
  return {
    clock,
    sent,
    queue,
    setLast: (v: number) => {
      last = v;
    },
    setReady: (v: boolean) => {
      ready = v;
    },
  };
}

const general = (): SessionState => {
  const w = worldState();
  return { ...w, chat: { ...w.chat, channels: "*#" } };
};

const run = (text: string, key?: string) =>
  handleIntent(general(), { type: "runCommand", text, key }, 5000);

describe("CommandQueue", () => {
  it("CommandQueue: spaces sends by 550ms", () => {
    const t = setup();
    t.queue.enqueue(".succes");
    t.queue.enqueue(".succes 0 1 0");
    t.queue.enqueue(".succes recompenses");
    expect(t.sent).toEqual([
      { at: 1000, line: out.chat.say("*", ".succes", "") },
    ]);
    t.clock.advance(549);
    expect(t.sent).toHaveLength(1);
    t.clock.advance(1);
    expect(t.sent.map((s) => s.at)).toEqual([1000, 1550]);
    t.clock.advance(550);
    expect(t.sent.map((s) => s.at)).toEqual([1000, 1550, 2100]);
    expect(t.sent[2]?.line).toBe("BM*|.succes recompenses|");
    expect(t.queue.size).toBe(0);
  });

  it("CommandQueue: waits after a general chat message", () => {
    const t = setup(900); // un `say` a `*` hace 100 ms
    t.queue.enqueue(".succes");
    t.clock.advance(449);
    expect(t.sent).toHaveLength(0);
    t.clock.advance(1);
    expect(t.sent).toEqual([{ at: 1450, line: "BM*|.succes|" }]);
  });

  it("CommandQueue: waits again if a say went out meanwhile", () => {
    const t = setup(0);
    t.queue.enqueue(".succes");
    expect(t.sent).toHaveLength(1);
    t.queue.enqueue(".succes voir 3");
    t.clock.advance(300);
    t.setLast(t.clock.now()); // `say` a `*` a los 300 ms
    t.clock.advance(250); // 550 desde el comando, 250 desde el say
    expect(t.sent).toHaveLength(1);
    t.clock.advance(300);
    expect(t.sent.map((s) => s.at)).toEqual([1000, 1850]);
  });

  it("CommandQueue: same key replaces pending command", () => {
    const t = setup();
    t.queue.enqueue(".succes 0 0 0", { key: "ach.list" });
    t.queue.enqueue(".succes 1 0 0", { key: "ach.list" });
    t.queue.enqueue(".succes voir 3", { key: "ach.detail" });
    t.queue.enqueue(".succes 2 0 0", { key: "ach.list" });
    // el primero salió ya; los demás esperan y la clave repetida deja solo el último, al final
    expect(t.queue.size).toBe(2);
    t.clock.advance(5000);
    expect(t.sent.map((s) => s.line)).toEqual([
      "BM*|.succes 0 0 0|",
      "BM*|.succes voir 3|",
      "BM*|.succes 2 0 0|",
    ]);
  });

  it("CommandQueue: replacing moves the command to the end", () => {
    const t = setup(1000);
    t.queue.enqueue("a", { key: "k" });
    t.queue.enqueue("b");
    t.queue.enqueue("c", { key: "k" });
    t.clock.advance(5000);
    expect(t.sent.map((s) => s.line)).toEqual(["BM*|b|", "BM*|c|"]);
  });

  it("CommandQueue: claim relist goes after the claim with a list pending", () => {
    // Sprint 27, revisión final: lista pedida y reclamación en menos de 550 ms. La relista de
    // `achievementClaim` debe salir después de `recuperer`, que responde con la página 0 de
    // Síntesis (`AchievementRuntime.java:213`); si sustituyera a la pendiente en su sitio, la
    // última respuesta sería esa página 0 y no la vista pedida.
    const t = setup(1000);
    t.queue.enqueue(".succes 1 3 0", { key: "ach.list" });
    t.queue.enqueue(".succes recuperer 4");
    t.queue.enqueue(".succes 1 3 0", { key: "ach.list" });
    t.clock.advance(5000);
    expect(t.sent.map((s) => s.line)).toEqual([
      "BM*|.succes recuperer 4|",
      "BM*|.succes 1 3 0|",
    ]);
  });

  it("CommandQueue: drops pending commands when it cannot send", () => {
    const t = setup(1000);
    t.queue.enqueue(".succes");
    t.setReady(false);
    t.clock.advance(5000);
    expect(t.sent).toHaveLength(0);
    expect(t.queue.size).toBe(0);
  });

  it("CommandQueue: dispose cancels the timer", () => {
    const t = setup(1000);
    t.queue.enqueue(".succes");
    t.queue.dispose();
    t.clock.advance(5000);
    expect(t.sent).toHaveLength(0);
  });

  it("CommandQueue: spacing constant is 550", () => {
    expect(COMMAND_SPACING_MS).toBe(550);
  });
});

describe("runCommand", () => {
  it("runCommand: accepts a command and emits a command effect", () => {
    const o = run(".succes 0 1 0", "ach.list");
    expect(o.result).toEqual({ ok: true });
    expect(o.effects).toEqual([
      { type: "command", text: ".succes 0 1 0", key: "ach.list" },
    ]);
    expect(o.state).toEqual(general());
  });

  it("runCommand: refuses pipe and u-grave", () => {
    for (const text of [".succes a|b", ".succes aùb", ".a<b", ".a>b"]) {
      const o = run(text);
      expect(o.result, text).toEqual({ ok: false, reason: "charset" });
      expect(o.effects).toEqual([]);
    }
  });

  it("runCommand: refuses over 200 chars", () => {
    const ok = run(`.${"a".repeat(199)}`);
    expect(ok.result).toEqual({ ok: true });
    const o = run(`.${"a".repeat(200)}`);
    expect(o.result).toEqual({ ok: false, reason: "length" });
    expect(o.effects).toEqual([]);
  });

  it("runCommand: refuses text without leading dot, and wrong phase or channel", () => {
    expect(run("hola").result).toEqual({ ok: false, reason: "invalid" });
    expect(run("").result).toEqual({ ok: false, reason: "invalid" });
    const w = worldState();
    const off = handleIntent(
      { ...w, chat: { ...w.chat, channels: "#" } },
      { type: "runCommand", text: ".succes" },
      0,
    );
    expect(off.result).toEqual({ ok: false, reason: "channelOff" });
    const idle = handleIntent(
      { ...w, phase: "charPick" },
      { type: "runCommand", text: ".succes" },
      0,
    );
    expect(idle.result).toEqual({ ok: false, reason: "phase" });
  });
});

describe("splitIdList", () => {
  it("splitIdList: never splits an id", () => {
    const ids = Array.from({ length: 60 }, (_, i) => 100000000 + i * 7919);
    const parts = splitIdList(".succes lot", ids);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) {
      expect(p.length).toBeLessThanOrEqual(200);
      expect(p.startsWith(".succes lot ")).toBe(true);
    }
    const back = parts.flatMap((p) =>
      p.slice(".succes lot ".length).split(",").map(Number),
    );
    expect(back).toEqual(ids);
  });

  it("splitIdList: single command when it fits, none when empty", () => {
    expect(splitIdList(".succes lot", [1, 2, 3])).toEqual([
      ".succes lot 1,2,3",
    ]);
    expect(splitIdList(".succes lot", [])).toEqual([]);
  });

  it("splitIdList: respects a custom max", () => {
    expect(splitIdList("x", [11, 22, 33], 8)).toEqual(["x 11,22", "x 33"]);
  });
});

import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import type { Intent } from "../../src/intents/types";
import type { SessionState } from "../../src/state/types";
import { charPickState, makeFight, worldState } from "../helpers";

const CHANNELS = "*#%!pi$:?^";

/** Mundo con los canales que manda el servidor al entrar (`cC+*#%!pi$:?^`). */
function chatWorld(over: Partial<SessionState> = {}): SessionState {
  const world = worldState();
  return {
    ...world,
    chat: { ...world.chat, channels: CHANNELS },
    ...over,
  };
}

const say = (
  channel: string,
  text: string,
  items?: { templateId: number; name: string; effects?: string }[],
): Intent => ({
  type: "say",
  channel,
  text,
  ...(items === undefined ? {} : { items }),
});

const sent = (effects: { type: string; line?: string }[]): string[] =>
  effects.flatMap((e) => (e.type === "send" && e.line ? [e.line] : []));

describe("say intent", () => {
  it("say: sends general and records the time", () => {
    const out = handleIntent(chatWorld(), say("*", "hola"), 1000);
    expect(out.result).toEqual({ ok: true });
    expect(sent(out.effects)).toEqual(["BM*|hola|"]);
    expect(out.state.chat.lastSendAt["*"]).toBe(1000);
  });

  it("say: spectator general goes to team", () => {
    const state = chatWorld({ fight: makeFight({ spectator: true }) });
    const out = handleIntent(state, say("*", "hola"), 1000);
    expect(out.result).toEqual({ ok: true });
    expect(sent(out.effects)).toEqual(["BM#|hola|"]);
    // El destino final es `#`: no cuenta para el antiflood de `*`.
    expect(out.state.chat.lastSendAt["*"]).toBeUndefined();
    // Un jugador en pelea que no es espectador sigue en `*`.
    const player = chatWorld({ fight: makeFight() });
    expect(sent(handleIntent(player, say("*", "hola"), 0).effects)).toEqual([
      "BM*|hola|",
    ]);
  });

  it("say: strips pipes and u-grave", () => {
    const out = handleIntent(chatWorld(), say("*", "a|b ù c|"), 0);
    expect(out.result).toEqual({ ok: true });
    expect(sent(out.effects)).toEqual(["BM*|ab  c|"]);
    const empty = handleIntent(chatWorld(), say("*", "|ù|"), 0);
    expect(empty.result).toEqual({ ok: false, reason: "invalid" });
    expect(empty.effects).toEqual([]);
  });

  it("say: replaces bracket items by degree index", () => {
    const out = handleIntent(
      chatWorld(),
      say(":", "vendo [Espada] y [Anillo]", [
        { templateId: 2411, name: "Espada", effects: "76#b#0#0#0d0+11" },
        { templateId: 8, name: "Anillo" },
      ]),
      0,
    );
    expect(out.result).toEqual({ ok: true });
    expect(sent(out.effects)).toEqual([
      "BM:|vendo °0 y °1|2411!76#b#0#0#0d0+11!8!.",
    ]);
  });

  it("say: truncates items data to 999", () => {
    const out = handleIntent(
      chatWorld(),
      say(":", "[Espada]", [
        { templateId: 2411, name: "Espada", effects: "a".repeat(1100) },
      ]),
      0,
    );
    expect(out.result).toEqual({ ok: true });
    const line = sent(out.effects)[0] ?? "";
    const data = line.slice("BM:|°0|".length);
    expect(data).toHaveLength(999);
    expect(data.startsWith("2411!aaa")).toBe(true);
    // 1000 exactos se respetan.
    const exact = handleIntent(
      chatWorld(),
      say(":", "[Espada]", [
        { templateId: 2411, name: "Espada", effects: "a".repeat(995) },
      ]),
      0,
    );
    expect((sent(exact.effects)[0] ?? "").slice("BM:|°0|".length)).toHaveLength(
      1000,
    );
  });

  it("say: refuses second general message within 500ms", () => {
    const first = handleIntent(chatWorld(), say("*", "uno"), 1000);
    expect(first.result.ok).toBe(true);
    const second = handleIntent(first.state, say("*", "dos"), 1499);
    expect(second.result).toEqual({ ok: false, reason: "tooFast" });
    expect(second.effects).toEqual([]);
    expect(second.state).toBe(first.state);
    const third = handleIntent(first.state, say("*", "tres"), 1500);
    expect(third.result).toEqual({ ok: true });
    // Otros canales no tienen antiflood local.
    const other = handleIntent(first.state, say(":", "venta"), 1001);
    expect(other.result).toEqual({ ok: true });
  });

  it("say: party channel needs a party, not just a pending invite", () => {
    const me = worldState().character?.name ?? "";
    const invited = chatWorld({
      party: {
        leaderId: null,
        leaderName: null,
        members: new Map(),
        following: null,
        invite: { from: "Jefe", to: me },
        locations: [],
      },
    });
    expect(handleIntent(invited, say("$", "hola"), 0).result.ok).toBe(false);
  });

  it("say: refuses whisper to self", () => {
    const state = chatWorld();
    expect(state.character?.name).toBe("Dcuno");
    const out = handleIntent(state, say("dCUNO", "yo"), 0);
    expect(out.result).toEqual({ ok: false, reason: "selfWhisper" });
    expect(out.effects).toEqual([]);
    const other = handleIntent(state, say("Dcdos", "psst"), 0);
    expect(sent(other.effects)).toEqual(["BMDcdos|psst|"]);
  });

  it("say: refuses disabled general channel", () => {
    const state: SessionState = {
      ...chatWorld(),
      chat: {
        lines: [],
        channels: "%",
        lastSendAt: {},
        privates: new Map(),
        unread: new Map(),
      },
    };
    const out = handleIntent(state, say("*", "hola"), 0);
    expect(out.result).toEqual({ ok: false, reason: "channelOff" });
    expect(out.effects).toEqual([]);
  });

  it("say: refuses outside the world, empty or too long text", () => {
    expect(handleIntent(charPickState(), say("*", "hola"), 0).result).toEqual({
      ok: false,
      reason: "phase",
    });
    expect(handleIntent(chatWorld(), say("*", ""), 0).result).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(
      handleIntent(chatWorld(), say("*", "x".repeat(201)), 0).result,
    ).toEqual({ ok: false, reason: "tooLong" });
    expect(
      handleIntent(chatWorld(), say("*", "x".repeat(200)), 0).result,
    ).toEqual({ ok: true });
    expect(handleIntent(chatWorld(), say("", "hola"), 0).result).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
});

describe("setChannel intent", () => {
  it("setChannel: one cC per letter and updates the state", () => {
    const off = handleIntent(
      chatWorld(),
      { type: "setChannel", letter: "%", on: false },
      0,
    );
    expect(off.result).toEqual({ ok: true });
    expect(sent(off.effects)).toEqual(["cC-%"]);
    expect(off.state.chat.channels).toBe("*#!pi$:?^");
    const on = handleIntent(
      off.state,
      { type: "setChannel", letter: "%", on: true },
      0,
    );
    expect(sent(on.effects)).toEqual(["cC+%"]);
    expect(on.state.chat.channels).toBe("*#!pi$:?^%");
    const many = handleIntent(
      chatWorld(),
      { type: "setChannel", letter: "pi", on: false },
      0,
    );
    expect(sent(many.effects)).toEqual(["cC-p", "cC-i"]);
    expect(many.state.chat.channels).toBe("*#%!$:?^");
  });

  it("setChannel: refuses empty letters and outside the world", () => {
    expect(
      handleIntent(chatWorld(), { type: "setChannel", letter: "", on: true }, 0)
        .result,
    ).toEqual({ ok: false, reason: "invalid" });
    expect(
      handleIntent(
        charPickState(),
        { type: "setChannel", letter: "*", on: true },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "phase" });
  });
});

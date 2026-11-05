/**
 * Sprint 20, T5: `installTurnAttention` aplica `turnAttention` con el gestor real, título y parpadeo
 * falsos y un origen de foco falso.
 */
import { createFakeClock, createHeroesManager } from "@dc/game-core";
import { describe, expect, it } from "vitest";

import { installTurnAttention } from "../../src/renderer/heroes/turnAttentionHost";

function setup(focused: boolean) {
  const manager = createHeroesManager({
    clock: createFakeClock(0),
    opener: () => Promise.resolve(),
    closer: () => Promise.resolve(),
  });
  manager.attachPrimary();
  manager.enable();
  const calls: string[] = [];
  let hasFocus = focused;
  const handlers = new Map<string, () => void>();
  const off = installTurnAttention({
    manager,
    win: {
      setTitle: (t) => calls.push(`title:${t}`),
      flashFrame: (on) => calls.push(`flash:${on}`),
      isFocused: () => hasFocus,
    },
    focus: {
      addEventListener: (type, cb) => handlers.set(type, cb),
      removeEventListener: (type) => handlers.delete(type),
    },
  });
  let n = 0;
  const feed = (event: Record<string, unknown>): void => {
    n += 1;
    manager.receive("h1", 1, { ...event, sequence: n } as never);
  };
  feed({
    type: "character",
    characterId: "38",
    name: "Dcuno",
    classId: 8,
    level: 80,
    portraitId: null,
    map: "1",
  });
  return {
    calls,
    feed,
    off,
    handlers,
    setFocus: (v: boolean) => {
      hasFocus = v;
      handlers.get(v ? "focus" : "blur")?.();
    },
  };
}

describe("installTurnAttention", () => {
  it("flashes while unfocused and clears on turn-end", () => {
    const t = setup(false);
    t.feed({ type: "fight-start" });
    t.feed({ type: "turn-start", actorId: "38", controllable: true });
    expect(t.calls).toEqual(["title:Te toca: Dcuno · Demonis", "flash:true"]);
    t.feed({ type: "turn-end", actorId: "38" });
    expect(t.calls.slice(2)).toEqual(["title:Demonis", "flash:false"]);
  });

  it("recovering focus stops the flash and does not flash when focused", () => {
    const t = setup(false);
    t.feed({ type: "turn-start", actorId: "38", controllable: true });
    t.setFocus(true);
    expect(t.calls).toEqual([
      "title:Te toca: Dcuno · Demonis",
      "flash:true",
      "title:Demonis",
      "flash:false",
    ]);
    const focused = setup(true);
    focused.feed({ type: "turn-start", actorId: "38", controllable: true });
    expect(focused.calls).toEqual(["title:Demonis"]);
  });

  it("uninstall stops the flash", () => {
    const t = setup(false);
    t.feed({ type: "turn-start", actorId: "38", controllable: true });
    t.off();
    expect(t.calls.at(-1)).toBe("flash:false");
    expect(t.handlers.size).toBe(0);
  });
});

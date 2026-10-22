import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import { charPickState, loginState, worldState } from "../helpers";

const enable = { type: "heroesEnable" as const };

describe("heroesEnable intent", () => {
  it("heroesEnable: sends YHQE1 once per connection after ASK", () => {
    const world = worldState();
    const first = handleIntent(world, enable, 0);
    expect(first.result).toEqual({ ok: true });
    expect(first.effects).toEqual([{ type: "send", line: "YHQE1" }]);
    expect(first.state.demonis.heroesEnabled).toBe(true);

    const second = handleIntent(first.state, enable, 0);
    expect(second.result).toEqual({ ok: true });
    expect(second.effects).toEqual([]);
    expect(second.state).toBe(first.state);
  });

  it("heroesEnable: refused before ASK", () => {
    for (const state of [loginState(), charPickState()]) {
      const out = handleIntent(state, enable, 0);
      expect(out.result).toEqual({ ok: false, reason: "phase" });
      expect(out.effects).toEqual([]);
    }
  });
});

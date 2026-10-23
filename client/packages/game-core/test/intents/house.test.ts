import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import { reduce } from "../../src/reduce";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

const sent = (effects: { type: string; line?: string }[]) =>
  effects.filter((e) => e.type === "send").map((e) => e.line);

const padOpen = (line = "KCK0|8"): SessionState => {
  const s = worldState();
  return feed(reduce, { ...s, world: { ...s.world, lastSkill: 84 } }, [line]);
};

describe("house intents", () => {
  it("submitCode refuses without open pad", () => {
    const s = worldState();
    const r = handleIntent(s, { type: "submitCode", code: "12345678" }, 0);
    expect(r.result).toEqual({ ok: false, reason: "unavailable" });
    expect(r.effects).toEqual([]);
    // Cerrado por `KV` tras un `KKE`: ya no hay teclado.
    const closed = feed(reduce, padOpen(), ["KKE", "KV"]);
    expect(
      handleIntent(closed, { type: "submitCode", code: "1" }, 0).result,
    ).toEqual({ ok: false, reason: "unavailable" });
  });

  it("submitCode refuses a pad that never opened (KCK without skill)", () => {
    const s = feed(reduce, worldState(), ["KCK0|8"]);
    expect(
      handleIntent(s, { type: "submitCode", code: "1" }, 0).result,
    ).toEqual({ ok: false, reason: "unavailable" });
  });

  it("submitCode refuses non digits", () => {
    const s = padOpen();
    for (const code of [
      "",
      "12a45678",
      "1234 678",
      "-1",
      "１２３",
      "123456789",
    ]) {
      const r = handleIntent(s, { type: "submitCode", code }, 0);
      expect(r.result).toEqual({ ok: false, reason: "invalid" });
      expect(r.effects).toEqual([]);
    }
  });

  it("submitCode sends KK0 in enter mode and KK1 in set mode", () => {
    const enter = handleIntent(
      padOpen("KCK0|8"),
      { type: "submitCode", code: "12345678" },
      0,
    );
    expect(enter.result).toEqual({ ok: true });
    expect(sent(enter.effects)).toEqual(["KK0|12345678"]);
    const set = handleIntent(
      padOpen("KCK1|8"),
      { type: "submitCode", code: "0042" },
      0,
    );
    expect(sent(set.effects)).toEqual(["KK1|0042"]);
  });

  it("submitCode clears the wrong flag", () => {
    const wrong = feed(reduce, padOpen(), ["KKE"]);
    expect(wrong.world.codePad?.wrong).toBe(true);
    const r = handleIntent(wrong, { type: "submitCode", code: "1" }, 0);
    expect(r.state.world.codePad?.wrong).toBe(false);
  });

  it("closeCode sends KV and drops the pad", () => {
    const r = handleIntent(padOpen(), { type: "closeCode" }, 0);
    expect(sent(r.effects)).toEqual(["KV"]);
    expect(r.state.world.codePad).toBeNull();
    expect(handleIntent(worldState(), { type: "closeCode" }, 0).result).toEqual(
      { ok: false, reason: "unavailable" },
    );
  });

  it("buy, sell and close need the sale dialog", () => {
    const none = worldState();
    for (const intent of [
      { type: "buyHouse" },
      { type: "sellHouse", price: 100 },
      { type: "closeHouseDialog" },
    ] as const) {
      expect(handleIntent(none, intent, 0).result).toEqual({
        ok: false,
        reason: "unavailable",
      });
    }
    const open = feed(reduce, none, ["hCK12|1500000"]);
    expect(sent(handleIntent(open, { type: "buyHouse" }, 0).effects)).toEqual([
      "hB1500000",
    ]);
    expect(
      sent(handleIntent(open, { type: "sellHouse", price: 2e9 }, 0).effects),
    ).toEqual(["hS2000000000"]);
    for (const price of [0, -5, 2e9 + 1, 1.5, Number.NaN]) {
      expect(
        handleIntent(open, { type: "sellHouse", price }, 0).result,
      ).toEqual({ ok: false, reason: "invalid" });
    }
    const closed = handleIntent(open, { type: "closeHouseDialog" }, 0);
    expect(sent(closed.effects)).toEqual(["hV"]);
    expect(closed.state.world.houseDialog).toBeNull();
  });

  it("leaveHouse sends hQ", () => {
    const r = handleIntent(worldState(), { type: "leaveHouse", id: 38 }, 0);
    expect(sent(r.effects)).toEqual(["hQ38"]);
    expect(
      handleIntent(worldState(), { type: "leaveHouse", id: -1 }, 0).result,
    ).toEqual({ ok: false, reason: "invalid" });
  });
});

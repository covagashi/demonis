/**
 * Sprint 29 T6: estado, reducer, intenciones y selectores de Gladiatrool.
 */

import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import type { Intent } from "../../src/intents/types";
import { reduce } from "../../src/reduce";
import { selectGladiatrool } from "../../src/selectors/gladiatrool";
import { createGladiatroolState } from "../../src/state/gladiatrool";
import type { SessionState } from "../../src/state/types";
import { idleView, OFFER_ID, STALE_CS, shopView, ygs } from "../gladia/lines";
import { feed, makeFight, worldState } from "../helpers";

const REQUEST_ID = "gtest0000000001a";

const withShop = (): SessionState =>
  feed(reduce, worldState(), [ygs(shopView(5))], 1000);

const act = (
  state: SessionState,
  intent: Omit<Extract<Intent, { type: "gladiaAction" }>, "type">,
) =>
  handleIntent(
    state,
    { type: "gladiaAction", requestId: REQUEST_ID, ...intent },
    2000,
  );

describe("Gladiatrool reducer", () => {
  it("parses YGS with run and shop", () => {
    const s = withShop();
    const view = s.demonis.gladiatrool.view;
    expect(view?.revision).toBe(5);
    expect(view?.run?.phase).toBe("SHOP");
    expect(view?.run?.shop[0]?.id).toBe(OFFER_ID);
    expect(s.demonis.gladiatrool.awaiting).toBeNull();
  });

  it("starts empty", () => {
    expect(worldState().demonis.gladiatrool).toEqual(createGladiatroolState());
  });

  it("stores a view without run", () => {
    const s = feed(reduce, worldState(), [ygs(idleView())]);
    expect(s.demonis.gladiatrool.view?.run).toBeUndefined();
    expect(s.demonis.gladiatrool.view?.incarnation).toBeNull();
    expect(selectGladiatrool(s).run).toBeNull();
  });

  it("ignores other cs and keeps awaiting on them", () => {
    const base = act(withShop(), { action: "reroll" }).state;
    const s = feed(reduce, base, ["cs<font color='#B9121B'>Otra cosa</font>"]);
    expect(s.demonis.gladiatrool.awaiting).not.toBeNull();
    expect(s.demonis.gladiatrool.lastCs).toBeNull();
  });

  it("closes the wait with a Gladiatrool error cs, without tags", () => {
    const base = act(withShop(), { action: "next" }).state;
    const s = feed(reduce, base, [STALE_CS]);
    expect(s.demonis.gladiatrool.awaiting).toBeNull();
    expect(s.demonis.gladiatrool.lastCs).toBe(
      "Gladiatrool : Vista obsoleta : actualiza antes de reintentar",
    );
    // La vista anterior se conserva.
    expect(s.demonis.gladiatrool.view?.revision).toBe(5);
  });

  it("clears everything when a character is selected", () => {
    const s = feed(reduce, withShop(), ["ASK|38|Dcuno|1|8|0|80|-1|-1|-1|"]);
    expect(s.demonis.gladiatrool).toEqual(createGladiatroolState());
  });
});

describe("gladiaAction", () => {
  it("sends the six-field line with the last revision and opens the wait", () => {
    const out = act(withShop(), { action: "buy", arg: OFFER_ID, slot: 2 });
    expect(out.result).toEqual({ ok: true });
    expect(out.effects).toEqual([
      { type: "send", line: `YGA|buy|${REQUEST_ID}|5|${OFFER_ID}|2` },
    ]);
    expect(out.state.demonis.gladiatrool.awaiting).toEqual({
      requestId: REQUEST_ID,
      action: "buy",
      sentAt: 2000,
    });
  });

  it("gladiaAction rejects slot out of range", () => {
    const s = withShop();
    for (const slot of [4, -3, 100, 1.5, Number.NaN]) {
      const out = act(s, { action: "sell", slot });
      expect(out.result, String(slot)).toEqual({ ok: false, reason: "slot" });
      expect(out.effects).toEqual([]);
      expect(out.state).toBe(s);
    }
    for (const slot of [-2, -1, 0, 3]) {
      expect(act(s, { action: "sell", slot }).result).toEqual({ ok: true });
    }
  });

  it("rejects bad arguments", () => {
    const s = withShop();
    expect(act(s, { action: "buy", arg: "x".repeat(121) }).result).toEqual({
      ok: false,
      reason: "tooLong",
    });
    expect(act(s, { action: "buy", arg: "a|b" }).result).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(act(s, { action: "BUY" }).result).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(act(s, { action: "buy", requestId: "corto" }).result).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(
      handleIntent(s, { type: "gladiaAction", action: "buy" }, 0).result,
    ).toEqual({ ok: false, reason: "invalid" });
  });

  it("needs a view and the world, and is single-flight", () => {
    expect(act(worldState(), { action: "start" }).result).toEqual({
      ok: false,
      reason: "unavailable",
    });
    const pending = act(withShop(), { action: "reroll" }).state;
    expect(act(pending, { action: "next" }).result).toEqual({
      ok: false,
      reason: "gladiatroolPending",
    });
    expect(
      act({ ...withShop(), phase: "login" }, { action: "start" }).result,
    ).toEqual({ ok: false, reason: "phase" });
  });
});

describe("gladiaView and gladiaExit", () => {
  it("gladiaView is spaced 300 ms and works while awaiting", () => {
    const pending = act(withShop(), { action: "reroll" }).state;
    const out = handleIntent(pending, { type: "gladiaView" }, 0);
    expect(out.result).toEqual({ ok: true });
    expect(out.effects).toEqual([
      {
        type: "sendSpaced",
        key: "gladia-view",
        line: "YGA|view",
        gapMs: 300,
      },
    ]);
  });

  it("gladiaExit is refused in a fight", () => {
    const s = withShop();
    expect(handleIntent(s, { type: "gladiaExit" }, 0)).toMatchObject({
      result: { ok: true },
      effects: [{ type: "send", line: "YGA|exit" }],
    });
    const fighting = { ...s, fight: makeFight() };
    expect(handleIntent(fighting, { type: "gladiaExit" }, 0)).toMatchObject({
      result: { ok: false, reason: "fight" },
      effects: [],
    });
  });
});

describe("selectGladiatrool", () => {
  it("exposes view, wait, errors, fight, level and class", () => {
    const base = withShop();
    const sel = selectGladiatrool(base);
    expect(sel.view?.revision).toBe(5);
    expect(sel.run?.phase).toBe("SHOP");
    expect(sel.awaiting).toBeNull();
    expect(sel.inFight).toBe(false);
    expect(sel.level).toBe(base.character?.level);
    expect(sel.classId).toBe(base.character?.classId);
    const pending = act(base, { action: "reroll" }).state;
    expect(selectGladiatrool(pending).awaiting?.sentAt).toBe(2000);
    const tweaked: SessionState = {
      ...base,
      fight: makeFight(),
      character:
        base.character === null
          ? null
          : { ...base.character, level: 49, classId: 13 },
    };
    expect(selectGladiatrool(tweaked)).toMatchObject({
      inFight: true,
      levelOk: false,
      classOk: false,
      eligible: false,
    });
    const ok: SessionState = {
      ...base,
      character:
        base.character === null
          ? null
          : { ...base.character, level: 50, classId: 12 },
    };
    expect(selectGladiatrool(ok).eligible).toBe(true);
  });
});

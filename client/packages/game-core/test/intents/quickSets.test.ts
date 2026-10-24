import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import type { Intent } from "../../src/intents/types";
import { reduce } from "../../src/reduce";
import type { SessionState } from "../../src/state/types";
import { charPickState, feed, worldState } from "../helpers";

const sendLines = (effects: { type: string; line?: string }[]) =>
  effects.filter((e) => e.type === "send").map((e) => e.line);

function withSets(): SessionState {
  return feed(reduce, worldState(), ["xC0|1|Prueba", "Os0|Prueba|1|16,2*"]);
}

function onMap(state: SessionState, id: number): SessionState {
  if (state.map === null) throw new Error("sin mapa");
  return { ...state, map: { ...state.map, id } };
}

describe("quick set intents", () => {
  it("create sends xE with the trimmed name and marks the slot pending", () => {
    const out = handleIntent(
      worldState(),
      { type: "quickSetCreate", index: 0, icon: 1, name: "  Prueba " },
      50,
    );
    expect(out.result).toEqual({ ok: true });
    expect(sendLines(out.effects)).toEqual(["xE0|1|Prueba"]);
    expect(out.state.inventory.quickSetPending.get(0)).toEqual({
      action: "create",
      at: 50,
    });
  });

  it("create refuses invalid data and an occupied slot", () => {
    const base = {
      type: "quickSetCreate",
      index: 1,
      icon: 1,
      name: "Prueba",
    } as const;
    for (const bad of [
      { ...base, name: "ab" },
      { ...base, name: "a*b" },
      { ...base, icon: 0 },
      { ...base, icon: 31 },
      { ...base, index: 10 },
      { ...base, index: -1 },
    ] satisfies Intent[]) {
      const out = handleIntent(worldState(), bad, 0);
      expect(out.result).toEqual({ ok: false, reason: "invalid" });
      expect(out.effects).toEqual([]);
    }
    expect(handleIntent(withSets(), { ...base, index: 0 }, 0).result).toEqual({
      ok: false,
      reason: "occupied",
    });
    expect(handleIntent(charPickState(), base, 0).result).toEqual({
      ok: false,
      reason: "phase",
    });
  });

  it("rename needs an existing set", () => {
    expect(
      handleIntent(
        worldState(),
        { type: "quickSetRename", index: 0, icon: 1, name: "Prueba" },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "notFound" });
    const out = handleIntent(
      withSets(),
      { type: "quickSetRename", index: 0, icon: 2, name: "Nuevo" },
      0,
    );
    expect(sendLines(out.effects)).toEqual(["xE0|2|Nuevo"]);
  });

  it("save, delete and equip need an existing set", () => {
    for (const type of [
      "quickSetSave",
      "quickSetDelete",
      "quickSetEquip",
    ] as const) {
      expect(handleIntent(worldState(), { type, index: 0 }, 0).result).toEqual({
        ok: false,
        reason: "notFound",
      });
    }
    expect(
      sendLines(
        handleIntent(withSets(), { type: "quickSetSave", index: 0 }, 0).effects,
      ),
    ).toEqual(["xS0"]);
    expect(
      sendLines(
        handleIntent(withSets(), { type: "quickSetDelete", index: 0 }, 0)
          .effects,
      ),
    ).toEqual(["xD0"]);
    expect(
      sendLines(
        handleIntent(withSets(), { type: "quickSetEquip", index: 0 }, 0)
          .effects,
      ),
    ).toEqual(["xL0"]);
  });

  it("quickSetEquip refused on map 12277", () => {
    const out = handleIntent(
      onMap(withSets(), 12277),
      { type: "quickSetEquip", index: 0 },
      0,
    );
    expect(out.result).toEqual({ ok: false, reason: "unavailable" });
    expect(out.effects).toEqual([]);
    expect(out.state.inventory.quickSetPending.size).toBe(0);
  });

  it("quickSetEquip refused in Gladiatrool, fight, exchange and with no energy", () => {
    const equip: Intent = { type: "quickSetEquip", index: 0 };
    expect(handleIntent(onMap(withSets(), 15008), equip, 0).result).toEqual({
      ok: false,
      reason: "unavailable",
    });
    const base = withSets();
    expect(
      handleIntent(
        { ...base, fight: { phase: "x" } } as unknown as SessionState,
        equip,
        0,
      ).result,
    ).toEqual({ ok: false, reason: "fight" });
    expect(
      handleIntent(
        { ...base, exchange: { phase: "open" } } as unknown as SessionState,
        equip,
        0,
      ).result,
    ).toEqual({ ok: false, reason: "busy" });
    expect(
      handleIntent(
        {
          ...base,
          stats: { energy: { current: 0, max: 100 } },
        } as unknown as SessionState,
        equip,
        0,
      ).result,
    ).toEqual({ ok: false, reason: "dead" });
  });

  it("a new action clears the previous rejection", () => {
    let s = feed(reduce, withSets(), [
      "cs<font color='#B9121B'>Este conjunto está vacío.</font>",
    ]);
    expect(s.inventory.quickSetError).not.toBeNull();
    s = handleIntent(s, { type: "quickSetSave", index: 0 }, 0).state;
    expect(s.inventory.quickSetError).toBeNull();
  });

  it("setQuickSetShortcut emits negative index plus one", () => {
    let s = withSets();
    let out = handleIntent(
      s,
      { type: "setQuickSetShortcut", position: 5, index: 0 },
      0,
    );
    expect(sendLines(out.effects)).toEqual(["OrA5;-1"]);
    s = feed(reduce, s, ["xC9|3|Ultimo"]);
    out = handleIntent(
      s,
      { type: "setQuickSetShortcut", position: 30, index: 9 },
      0,
    );
    expect(sendLines(out.effects)).toEqual(["OrA30;-10"]);
  });

  it("setQuickSetShortcut refuses bad positions and missing sets", () => {
    for (const position of [0, 31, 1.5]) {
      expect(
        handleIntent(
          withSets(),
          { type: "setQuickSetShortcut", position, index: 0 },
          0,
        ).result,
      ).toEqual({ ok: false, reason: "invalid" });
    }
    expect(
      handleIntent(
        withSets(),
        { type: "setQuickSetShortcut", position: 5, index: 3 },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "notFound" });
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isTacticMode,
  resetAllTacticModes,
  resetTacticMode,
  setTacticMode,
  subscribeTacticMode,
  toggleTacticMode,
} from "../../../src/renderer/fight/tacticStore";
import { applyTacticMode } from "../../../src/renderer/fight/tacticView";

afterEach(() => resetAllTacticModes());

describe("tacticStore", () => {
  it("tactic store: toggles per session and resets", () => {
    toggleTacticMode("a");
    expect(isTacticMode("a")).toBe(true);
    expect(isTacticMode("b")).toBe(false);
    toggleTacticMode("b");
    resetTacticMode("a");
    expect(isTacticMode("a")).toBe(false);
    expect(isTacticMode("b")).toBe(true);
  });

  it("tactic store: only notifies on real changes and ignores an empty session", () => {
    const listener = vi.fn();
    const off = subscribeTacticMode(listener);
    setTacticMode("", true);
    setTacticMode("a", false);
    expect(listener).not.toHaveBeenCalled();
    setTacticMode("a", true);
    setTacticMode("a", true);
    expect(listener).toHaveBeenCalledTimes(1);
    off();
  });

  it("tactic view: applyTacticMode passes the session state and the colorful flag", () => {
    const calls: [boolean, boolean][] = [];
    const view = {
      setTacticMode: (on: boolean, c: boolean) => calls.push([on, c]),
    };
    applyTacticMode(view, "a", true);
    toggleTacticMode("a");
    applyTacticMode(view, "a", true);
    expect(calls).toEqual([
      [false, true],
      [true, true],
    ]);
  });
});

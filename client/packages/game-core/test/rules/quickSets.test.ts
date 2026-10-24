import { describe, expect, it } from "vitest";

import {
  GLADIATROOL_MAPS,
  QUICK_SET_BLOCKED_MAP,
  quickSetBlocked,
  validateIcon,
  validateQuickSetName,
} from "../../src/rules/quickSets";
import type { SessionState } from "../../src/state/types";
import { worldState } from "../helpers";

function onMap(state: SessionState, id: number): SessionState {
  if (state.map === null) throw new Error("sin mapa");
  return { ...state, map: { ...state.map, id } };
}

describe("validateQuickSetName", () => {
  it("validateQuickSetName rejects star and angle brackets", () => {
    for (const bad of [
      "ab*c",
      "a<bc",
      "abc>",
      "a|bc",
      "a\rbc",
      "a\nbc",
      "a\0bc",
    ]) {
      expect(validateQuickSetName(bad)).toBeNull();
    }
  });

  it("trims and enforces 3 to 20 characters", () => {
    expect(validateQuickSetName("  Prueba  ")).toBe("Prueba");
    expect(validateQuickSetName("ab")).toBeNull();
    expect(validateQuickSetName("  ab  ")).toBeNull();
    expect(validateQuickSetName("a".repeat(20))).toBe("a".repeat(20));
    expect(validateQuickSetName("a".repeat(21))).toBeNull();
    expect(validateQuickSetName(42 as unknown as string)).toBeNull();
  });
});

describe("validateIcon", () => {
  it("accepts integers 1 to 30", () => {
    expect(validateIcon(1)).toBe(true);
    expect(validateIcon(30)).toBe(true);
    expect(validateIcon(0)).toBe(false);
    expect(validateIcon(31)).toBe(false);
    expect(validateIcon(1.5)).toBe(false);
  });
});

describe("quickSetBlocked", () => {
  it("is null in a normal world state", () => {
    expect(quickSetBlocked(worldState())).toBeNull();
  });

  it("blocks map 12277 and the Gladiatrool maps", () => {
    expect(QUICK_SET_BLOCKED_MAP).toBe(12277);
    expect(quickSetBlocked(onMap(worldState(), 12277))).toBe("map12277");
    expect(GLADIATROOL_MAPS).toEqual([
      15000, 15008, 15016, 15024, 15032, 15040, 15048, 15056, 15064, 15072,
    ]);
    for (const id of GLADIATROOL_MAPS) {
      expect(quickSetBlocked(onMap(worldState(), id))).toBe("gladiatrool");
    }
  });

  it("blocks during a fight, an exchange and with zero energy", () => {
    const base = worldState();
    expect(
      quickSetBlocked({
        ...base,
        fight: { phase: "x" },
      } as unknown as SessionState),
    ).toBe("fight");
    expect(
      quickSetBlocked({
        ...base,
        exchange: { phase: "open" },
      } as unknown as SessionState),
    ).toBe("exchange");
    expect(
      quickSetBlocked({
        ...base,
        stats: { energy: { current: 0, max: 10000 } },
      } as unknown as SessionState),
    ).toBe("dead");
  });
});

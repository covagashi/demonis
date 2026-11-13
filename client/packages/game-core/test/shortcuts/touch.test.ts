import { describe, expect, it } from "vitest";

import {
  actionsWithoutTouchSubstitute,
  SHORTCUT_ACTIONS,
  touchSubstituteOf,
} from "../../src/index";

describe("touch substitutes (sprint 55, T6)", () => {
  it("touch: every shortcut action declares how it is done without a keyboard", () => {
    expect(actionsWithoutTouchSubstitute()).toEqual([]);
    for (const action of SHORTCUT_ACTIONS) {
      const sub = touchSubstituteOf(action.id);
      expect(sub, action.id).toBeDefined();
      expect(sub?.where.length, action.id).toBeGreaterThan(5);
    }
  });

  it("touch: an unknown action has no substitute, so a new shortcut fails the check", () => {
    expect(touchSubstituteOf("brandNewShortcut")).toBeUndefined();
  });

  it("touch: menu substitutes name the entry of the phone menu", () => {
    for (const action of SHORTCUT_ACTIONS) {
      const sub = touchSubstituteOf(action.id);
      if (sub?.via === "menu") expect(sub.entry, action.id).toBeTruthy();
      else expect(sub?.entry, action.id).toBeUndefined();
    }
  });
});

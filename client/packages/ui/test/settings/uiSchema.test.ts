import { DEFAULT_SETTINGS } from "@dc/game-core";
import { describe, expect, it } from "vitest";

import { HIDDEN_SETTINGS } from "../../src/settings/uiSchema";

function has(path: string): boolean {
  let v: unknown = DEFAULT_SETTINGS;
  for (const part of path.split(".")) {
    if (typeof v !== "object" || v === null || !(part in v)) return false;
    v = (v as Record<string, unknown>)[part];
  }
  return true;
}

describe("HIDDEN_SETTINGS", () => {
  it("lists only paths that exist in SettingsV1", () => {
    for (const path of HIDDEN_SETTINGS) expect(has(path)).toBe(true);
    expect(HIDDEN_SETTINGS).toEqual(["chat.censorship"]);
  });
});

import { describe, expect, it } from "vitest";

import { out } from "../src/emit/index";

describe("out", () => {
  it("out is frozen per family", () => {
    expect(Object.isFrozen(out)).toBe(true);
    expect(Object.keys(out).sort()).toEqual([
      "basic",
      "chat",
      "demonis",
      "dialog",
      "exchange",
      "fight",
      "friends",
      "game",
      "guild",
      "hdv",
      "heroes",
      "house",
      "hud",
      "item",
      "job",
      "league",
      "login",
      "mount",
      "move",
      "quest",
      "zaap",
    ]);
    expect(Object.isFrozen(out.login)).toBe(true);
    expect(Object.isFrozen(out.game)).toBe(true);
    expect(Object.isFrozen(out.basic)).toBe(true);
  });

  it("emits version with defaults", () => {
    expect(out.login.version()).toBe("1.43.7e|es");
    expect(out.login.version("1.43.7", "fr")).toBe("1.43.7|fr");
  });
});

import { describe, expect, it } from "vitest";

import { name } from "../src/index";

describe("smoke", () => {
  it("smoke: @dc/game-core loads", () => {
    expect(name).toBe("@dc/game-core");
  });
});

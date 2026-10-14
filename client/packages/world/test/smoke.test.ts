import { describe, expect, it } from "vitest";

import { name } from "../src/index";

describe("smoke", () => {
  it("smoke: @dc/world loads", () => {
    expect(name).toBe("@dc/world");
  });
});

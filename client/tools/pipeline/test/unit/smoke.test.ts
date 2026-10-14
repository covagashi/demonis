import { describe, expect, it } from "vitest";

import { name } from "../../src/index";

describe("smoke", () => {
  it("smoke: @dc/pipeline loads", () => {
    expect(name).toBe("@dc/pipeline");
  });
});

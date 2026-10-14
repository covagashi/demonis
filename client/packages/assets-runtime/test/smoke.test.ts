import { describe, expect, it } from "vitest";

import { name } from "../src/index";

describe("smoke", () => {
  it("smoke: @dc/assets-runtime loads", () => {
    expect(name).toBe("@dc/assets-runtime");
  });
});

import { describe, expect, it } from "vitest";

import { name } from "../src/index";

describe("smoke", () => {
  it("smoke: @dc/oracle-proxy loads", () => {
    expect(name).toBe("@dc/oracle-proxy");
  });
});

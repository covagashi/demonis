import { describe, expect, it } from "vitest";

import { name } from "../src/index";

describe("net-node", () => {
  it("exports the package name", () => {
    expect(name).toBe("@dc/net-node");
  });
});

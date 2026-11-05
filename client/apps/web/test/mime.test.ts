import { describe, expect, it } from "vitest";

import { assetMime } from "../vite/mime";

describe("assetMime", () => {
  it("devuelve el tipo por extensión", () => {
    expect(assetMime("a/b.json")).toBe("application/json");
    expect(assetMime("a/b.WEBP")).toBe("image/webp");
    expect(assetMime("a/b")).toBe("application/octet-stream");
  });
});

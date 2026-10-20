import { describe, expect, it } from "vitest";

import { bannerName } from "../../src/ui/banners";

describe("ui-banners", () => {
  it("ui-banners: keeps the number and drops other files", () => {
    expect(bannerName("17.png")).toBe("17.webp");
    expect(bannerName("10.jpg")).toBe("10.webp");
    expect(bannerName("3.JPEG")).toBe("3.webp");
    expect(bannerName("Thumbs.db")).toBeNull();
    expect(bannerName("logo.png")).toBeNull();
  });
});

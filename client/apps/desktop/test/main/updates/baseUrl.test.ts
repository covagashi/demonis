import { describe, expect, it } from "vitest";

import { normalizeBaseUrl } from "../../../src/main/updates/baseUrl";

describe("normalizeBaseUrl", () => {
  it("accepts https and local http only", () => {
    expect(normalizeBaseUrl("https://u.example/")).toBe("https://u.example");
    expect(normalizeBaseUrl("http://127.0.0.1:8080")).toBe(
      "http://127.0.0.1:8080",
    );
    expect(normalizeBaseUrl("http://localhost:1/x/")).toBe(
      "http://localhost:1/x",
    );
    expect(normalizeBaseUrl("http://u.example")).toBeNull();
    expect(normalizeBaseUrl("ftp://u.example")).toBeNull();
    expect(normalizeBaseUrl("https://user:pw@u.example")).toBeNull();
    expect(normalizeBaseUrl("https://u.example/?q=1")).toBeNull();
    expect(normalizeBaseUrl("nonsense")).toBeNull();
    expect(normalizeBaseUrl(null)).toBeNull();
  });
});

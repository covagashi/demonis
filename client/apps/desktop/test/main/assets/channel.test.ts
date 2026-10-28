import { describe, expect, it } from "vitest";

import { normalizeBaseUrl } from "../../../src/main/assets/baseUrl";
import {
  checkChannel,
  compareSemver,
  parseChannel,
} from "../../../src/main/assets/channel";

const OK = {
  version: "0123456789ab",
  manifestSha1: "a".repeat(40),
  totalBytes: 10,
  fileCount: 2,
  minApp: "1.0.0",
  pipelineVersion: "0.1.0",
};

describe("channel", () => {
  it("channel parse validates every field", () => {
    expect(parseChannel(JSON.stringify(OK))).toEqual(OK);
    for (const bad of [
      "no json",
      "null",
      JSON.stringify({ ...OK, version: "../x" }),
      JSON.stringify({ ...OK, manifestSha1: "zz" }),
      JSON.stringify({ ...OK, totalBytes: -1 }),
      JSON.stringify({ ...OK, fileCount: "2" }),
      JSON.stringify({ ...OK, minApp: "latest" }),
      JSON.stringify({ ...OK, pipelineVersion: 1 }),
    ]) {
      expect(() => parseChannel(bad), bad).toThrow();
    }
  });

  it("channel checks minApp before the pipeline major", () => {
    const channel = parseChannel(JSON.stringify(OK));
    expect(checkChannel(channel, "1.0.0")).toBe("ok");
    expect(checkChannel(channel, "0.9.9")).toBe("appTooOld");
    expect(
      checkChannel({ ...channel, pipelineVersion: "0.9.0" }, "1.0.0"),
    ).toBe("ok");
    expect(
      checkChannel({ ...channel, pipelineVersion: "1.0.0" }, "1.0.0"),
    ).toBe("incompatible");
    expect(
      checkChannel(
        { ...channel, pipelineVersion: "1.0.0", minApp: "9.0.0" },
        "1.0.0",
      ),
    ).toBe("appTooOld");
  });

  it("compareSemver orders releases and prereleases", () => {
    expect(compareSemver("1.2.3", "1.2.3")).toBe(0);
    expect(compareSemver("1.10.0", "1.9.0")).toBeGreaterThan(0);
    expect(compareSemver("1.0.0-beta", "1.0.0")).toBeLessThan(0);
  });

  it("baseUrl accepts https and local http only", () => {
    expect(normalizeBaseUrl("https://cdn.example.org/demonis/")).toBe(
      "https://cdn.example.org/demonis",
    );
    expect(normalizeBaseUrl("http://127.0.0.1:8080")).toBe(
      "http://127.0.0.1:8080",
    );
    expect(normalizeBaseUrl("http://localhost:9/x")).toBe(
      "http://localhost:9/x",
    );
    for (const bad of [
      "http://example.org",
      "ftp://127.0.0.1",
      "file:///tmp",
      "https://u:p@example.org",
      "https://example.org/?q=1",
      "nada",
    ]) {
      expect(normalizeBaseUrl(bad), bad).toBeNull();
    }
  });
});

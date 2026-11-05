import { describe, expect, it } from "vitest";

import { sameOriginPath } from "../src/sw/register";
import {
  assetRel,
  fnv1a32,
  isWebIndex,
  objectUrl,
  shardFor,
  shardKey,
  shardUrl,
  type WebIndex,
} from "../src/sw/resolve";

const index: WebIndex = {
  v: 1,
  version: "3a55c17fa2c3",
  files: 3,
  bytes: 10,
  shards: { maps: ["aaa", "bbb"], ui: ["ccc"], "": ["ddd"] },
};

describe("service worker: resolve", () => {
  it("hashes like the pipeline (same reference vectors as web-publish.test.ts)", () => {
    expect(fnv1a32("")).toBe(0x811c9dc5);
    expect(fnv1a32("a")).toBe(0xe40c292c);
    expect(fnv1a32("foobar")).toBe(0xbf9cf968);
  });

  it("picks the shard of a path by folder and hash", () => {
    expect(shardKey("maps/1.json")).toBe("maps");
    expect(shardKey("top.json")).toBe("");
    const rel = "maps/10000_0706131721X.json";
    expect(shardFor(index, rel)).toBe(["aaa", "bbb"][fnv1a32(rel) % 2]);
    expect(shardFor(index, "ui/x.webp")).toBe("ccc");
    expect(shardFor(index, "top.json")).toBe("ddd");
    expect(shardFor(index, "nope/x.json")).toBeNull();
  });

  it("only handles game assets under the prefix", () => {
    expect(assetRel("/assets/maps/1.json", "/assets/")).toBe("maps/1.json");
    expect(assetRel("/assets/lang/es/a%20b.json", "/assets/")).toBe(
      "lang/es/a b.json",
    );
    for (const p of [
      "/assets/_index.json",
      "/assets/_o/aa/aa.json",
      "/assets/_shards/x.json",
      "/assets/",
      "/app/index.js",
      "/assets/%E0%A4%A",
      "/assets/a/../b",
    ]) {
      expect(assetRel(p, "/assets/")).toBeNull();
    }
  });

  it("builds object and shard urls", () => {
    expect(objectUrl("/assets/", "ab12cd.webp")).toBe(
      "/assets/_o/ab/ab12cd.webp",
    );
    expect(shardUrl("/assets/", "ff00")).toBe("/assets/_shards/ff00.json");
  });

  it("validates the index shape", () => {
    expect(isWebIndex(index)).toBe(true);
    expect(isWebIndex({ v: 2, version: "x", shards: {} })).toBe(false);
    expect(isWebIndex(null)).toBe(false);
  });

  it("registers only for same-origin assets", () => {
    expect(sameOriginPath("/assets/", "https://pippop.shop")).toBe("/assets/");
    expect(
      sameOriginPath("https://cdn.pippop.shop/a/", "https://pippop.shop"),
    ).toBeNull();
  });
});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import type { PipelinePaths } from "../../src/config";
import { stagePublish } from "../../src/manifest/publish";
import { sha1 } from "../../src/util/hash";
import { stableStringify } from "../../src/util/json";

function tmpPaths(): { root: string; paths: PipelinePaths } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "publish-"));
  const out = path.join(root, "out");
  fs.mkdirSync(path.join(out, "_build"), { recursive: true });
  const cache = path.join(root, "cache");
  fs.mkdirSync(path.join(cache, "census"), { recursive: true });
  return {
    root,
    paths: {
      rc: root,
      out,
      build: path.join(out, "_build"),
      cache,
      vendor: path.join(root, "vendor"),
      php: path.join(root, "php"),
      vendorLock: path.join(root, "vendor.lock.json"),
    },
  };
}

describe("publish", () => {
  it("manifest version is content hash and has no timestamps", async () => {
    const { paths } = tmpPaths();
    fs.writeFileSync(path.join(paths.out, "a.png"), "A");
    fs.writeFileSync(path.join(paths.out, "b.svg"), "<svg/>");
    fs.writeFileSync(path.join(paths.out, "_build", "census.json"), "{}");
    fs.writeFileSync(
      path.join(paths.cache, "census", "sources.json"),
      stableStringify({ "clips/x.swf": "abc123" }),
    );
    const m = await stagePublish(paths);

    const expectedFiles = {
      "a.png": sha1("A"),
      "b.svg": sha1("<svg/>"),
    };
    expect(m.files).toEqual(expectedFiles);
    expect(m.version).toBe(sha1(stableStringify(expectedFiles)).slice(0, 12));
    expect(m.sources).toEqual({ "clips/x.swf": "abc123" });
    expect(m.scales).toEqual([2]);
    expect(Object.keys(m).sort()).toEqual([
      "files",
      "pipelineVersion",
      "scales",
      "sources",
      "version",
    ]);
    const raw = fs.readFileSync(path.join(paths.out, "manifest.json"), "utf8");
    expect(raw.endsWith("\n")).toBe(true);
    expect(JSON.parse(raw)).toEqual(m);
    // una segunda pasada no cambia el manifest (determinista)
    const m2 = await stagePublish(paths);
    expect(m2.version).toBe(m.version);
  });

  it("writes a valid manifest with empty OUT", async () => {
    const { paths } = tmpPaths();
    const m = await stagePublish(paths);
    expect(m.files).toEqual({});
    expect(m.version).toBe(sha1(stableStringify({})).slice(0, 12));
  });
});

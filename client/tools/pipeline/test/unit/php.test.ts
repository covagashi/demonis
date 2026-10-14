import { describe, expect, it } from "vitest";

import { PHP_MEMORY_LIMIT, phpArgs } from "../../src/config";

describe("php memory limit", () => {
  it("php args include the shared memory limit", () => {
    expect(PHP_MEMORY_LIMIT).toBe("2G");
    const args = phpArgs(["vendor/bin/swf-extract", "-e", "510"]);
    expect(args.slice(0, 2)).toEqual(["-d", "memory_limit=2G"]);
    expect(args.slice(2)).toEqual(["vendor/bin/swf-extract", "-e", "510"]);
    expect(args.join(" ")).not.toContain("memory_limit=-1");
  });
});

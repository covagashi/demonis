import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DIRS = [
  join(import.meta.dirname, "../../src/settings"),
  join(import.meta.dirname, "../../../game-core/src/settings"),
];

describe("settings", () => {
  it("settings are global not per session", () => {
    let files = 0;
    for (const dir of DIRS) {
      for (const name of readdirSync(dir)) {
        if (!name.endsWith(".ts")) continue;
        files++;
        const text = readFileSync(join(dir, name), "utf8");
        expect(text, name).not.toMatch(
          /sessionId|SessionId|useActiveSession|perSession|bySession/,
        );
      }
    }
    expect(files).toBeGreaterThanOrEqual(5);
  });
});

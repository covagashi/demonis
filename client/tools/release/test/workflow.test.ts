import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

const WORKFLOW = join(
  import.meta.dirname,
  "../../../../.github/workflows/client-release.yml",
);

describe("release workflow", () => {
  it("client-release workflow is manual only and pins actions by sha", async () => {
    const text = await readFile(WORKFLOW, "utf8");
    const doc = parse(text) as {
      on: Record<string, unknown>;
      jobs: Record<
        string,
        {
          strategy: { matrix: { os: string[] } };
          steps: { uses?: string; run?: string }[];
        }
      >;
    };
    expect(Object.keys(doc.on)).toEqual(["workflow_dispatch"]);
    const job = doc.jobs.build;
    expect(job?.strategy.matrix.os).toEqual([
      "ubuntu-latest",
      "windows-latest",
      "macos-latest",
    ]);
    const steps = job?.steps ?? [];
    for (const step of steps) {
      if (step.uses) expect(step.uses).toMatch(/@[0-9a-f]{40}$/);
    }
    const runs = steps.map((s) => s.run).filter(Boolean);
    expect(runs).toContain("pnpm install --frozen-lockfile");
    expect(runs).toContain("pnpm check");
    expect(runs).toContain("pnpm release:build");
    expect(runs.some((r) => r?.includes("scan-package --all"))).toBe(true);
  });
});

/** T6: jinetes de `clips/sprites/chevauchor` en modo piezas -> OUT/riders/<gfx>/. */
import type { PipelinePaths } from "../config";
import { runSpriteTasks, type SpriteRunResult, spriteTasks } from "./stage";
import type { SpriteWarning } from "./types";

export interface RidersResult {
  written: number;
  warnings: SpriteWarning[];
  errors: string[];
  run: SpriteRunResult;
}

export async function exportRiders(
  paths: PipelinePaths,
  opts: { jobs: number; only?: string },
): Promise<RidersResult> {
  const tasks = spriteTasks(paths, {
    ...(opts.only !== undefined ? { only: opts.only } : {}),
    categories: ["rider"],
  });
  const run = await runSpriteTasks(tasks, opts.jobs, "riders");
  return {
    written: run.ok.length,
    warnings: run.ok.flatMap((r) => r.warnings),
    errors: run.failed.map((f) => `${f.rel}: ${f.error}`),
    run,
  };
}

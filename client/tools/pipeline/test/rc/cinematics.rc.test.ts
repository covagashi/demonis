import { execFileSync } from "node:child_process";
import path from "node:path";

import { beforeAll, describe, expect, it } from "vitest";
import type { PipelinePaths } from "../../src/config";
import {
  type CinematicEntry,
  stageCinematics,
} from "../../src/data/cinematics";
import { readJson, requireRc, tmpPaths } from "./helpers";

let paths: PipelinePaths;
let result: { entries: number; code: number };

beforeAll(async () => {
  requireRc();
  paths = tmpPaths("cinematics");
  result = await stageCinematics(paths);
}, 900000);

describe("cinematics (sprint 52, H29)", () => {
  it("converts the cable car cinematics the server sends and the intro of TB (sprint 53)", () => {
    expect(result).toEqual({ entries: 3, code: 0 });
    const index = readJson(
      path.join(paths.out, "cinematics", "index.json"),
    ) as Record<string, CinematicEntry>;
    expect(Object.keys(index)).toEqual(["3", "4", "8"]);
    expect(index["3"]).toMatchObject({
      frames: 192,
      fps: 20,
      width: 742,
      height: 432,
    });
    expect(index["4"]).toMatchObject({ frames: 180, fps: 20 });
    expect(index["8"]).toMatchObject({
      frames: 3309,
      fps: 20,
      width: 742,
      height: 560,
    });
  });

  it("the intro keeps its subtitles out of the video and lists when each one lives (sprint 53, E13)", () => {
    const index = readJson(
      path.join(paths.out, "cinematics", "index.json"),
    ) as Record<string, CinematicEntry>;
    const spans = index["8"]?.subtitles ?? [];
    expect(spans.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(spans[0]?.from).toBe(1);
    expect(spans.filter((s) => s.center).map((s) => s.n)).toEqual([8]);
    for (const span of spans) {
      expect(span.to).toBeGreaterThanOrEqual(span.from);
      expect(span.to).toBeLessThanOrEqual(3309);
    }
    expect(index["3"]?.subtitles).toBeUndefined();
    expect(index["4"]?.subtitles).toBeUndefined();
  });

  it("the MP4 has every frame of the SWF at the loader speed", () => {
    const probe = execFileSync("ffprobe", [
      "-v",
      "error",
      "-show_entries",
      "stream=codec_name,width,height,r_frame_rate,nb_frames",
      "-of",
      "csv=p=0",
      path.join(paths.out, "cinematics", "4.mp4"),
    ]).toString("utf8");
    expect(probe.trim()).toBe("h264,742,432,20/1,180");
  });
});

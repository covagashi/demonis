import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import type { PipelinePaths } from "../../src/config";
import { stageAudioIndex } from "../../src/shapes/audio";

const LANG = {
  AUE: {
    "10": { f: "fx_10.mp3", v: 150, l: false },
    "2": { f: "fx_2.mp3", v: 100, l: true },
    "3": { f: "fx_3.mp3", v: 100, l: false },
    "4": { f: "EVENT", v: 100, l: false },
  },
  AUEC: { A: 2, B: 10, GAME_EVENT: 4 },
  AUM: { "7": { f: "loc_a.mp3", v: 90, l: true } },
  AUMC: { PLACE_A: 7 },
  AUA: { "1": { n: [2, 10], bg: [3], mind: 15, maxd: 30 } },
  AUAC: { ENV_A: 1 },
};

function setup(): PipelinePaths {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "audio-index-"));
  fs.mkdirSync(path.join(out, "lang", "es"), { recursive: true });
  fs.mkdirSync(path.join(out, "audio", "fx"), { recursive: true });
  fs.mkdirSync(path.join(out, "audio", "music"), { recursive: true });
  fs.writeFileSync(
    path.join(out, "lang", "es", "audio.json"),
    JSON.stringify(LANG),
  );
  for (const f of ["fx_2.mp3", "fx_10.mp3", "EVENT.mp3"]) {
    fs.writeFileSync(path.join(out, "audio", "fx", f), "x");
  }
  fs.writeFileSync(path.join(out, "audio", "music", "loc_a.mp3"), "x");
  return { out } as PipelinePaths;
}

describe("audio-index", () => {
  it("audio-index: same output twice", async () => {
    const paths = setup();
    const file = path.join(paths.out, "audio", "index.json");
    await stageAudioIndex(paths);
    const first = fs.readFileSync(file, "utf8");
    await stageAudioIndex(paths);
    expect(fs.readFileSync(file, "utf8")).toBe(first);
    const index = JSON.parse(first);
    expect(index.version).toBe(1);
    expect(Object.keys(index.effects)).toEqual(["2", "10"]);
    expect(index.missing).toEqual([3, 4]);
    expect(index.effects["10"]).toEqual({
      file: "fx/fx_10.mp3",
      volume: 150,
      loop: false,
    });
    expect(index.ambiances["1"].minDelaySec).toBe(15);
    fs.rmSync(paths.out, { recursive: true, force: true });
  });
});

import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import type { AudioIndex } from "../../src/shapes/audio";
import { startsWithMp3Sync } from "../../src/shapes/audio";
import { base, readJson } from "./helpers";

const out = (...p: string[]): string => path.join(base.out, ...p);

describe("audio", () => {
  it("905 effects and 48 musics extracted", () => {
    const fx = fs
      .readdirSync(out("audio", "fx"))
      .filter((f) => f.endsWith(".mp3"));
    const music = fs
      .readdirSync(out("audio", "music"))
      .filter((f) => f.endsWith(".mp3"));
    expect(fx.length).toBe(905);
    expect(music.length).toBe(48);
    for (const f of [fx[0], fx[fx.length - 1]]) {
      const b = fs.readFileSync(out("audio", "fx", f as string));
      expect(startsWithMp3Sync(b), f).toBe(true);
    }
    const b = fs.readFileSync(out("audio", "music", music[0] as string));
    expect(startsWithMp3Sync(b)).toBe(true);
  });

  it("HIT_DEFAUT resolves to fx_466.mp3", () => {
    const index = readJson<AudioIndex>(out("audio", "index.json"));
    const id = index.effectNames.HIT_DEFAUT;
    expect(id).toBe(466);
    expect(index.effects[String(id)]).toEqual({
      file: "audio/fx/fx_466.mp3",
      volume: 70,
      loop: false,
    });
    expect(fs.existsSync(out("audio", "fx", "fx_466.mp3"))).toBe(true);
    expect(index.musics["128"]?.file.startsWith("audio/music/")).toBe(true);
    expect(Object.keys(index.ambiances).length).toBe(20);
  });

  it("only speakingItems 1..3 are missing", () => {
    const index = readJson<AudioIndex>(out("audio", "index.json"));
    expect(index.missing).toEqual([
      "speakingItems_1",
      "speakingItems_2",
      "speakingItems_3",
    ]);
  });
});

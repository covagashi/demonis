import { describe, expect, it } from "vitest";

import { mp3FromSoundData, startsWithMp3Sync } from "../../src/shapes/audio";

describe("mp3 extraction", () => {
  it("strips seekSamples and keeps the mp3 frame sync", () => {
    // SeekSamples (int16) + frames MPEG-1 layer 3 (FF FB ...)
    const body = Uint8Array.from([0x34, 0x12, 0xff, 0xfb, 0x90, 0x64, 0x00]);
    const mp3 = mp3FromSoundData(body);
    expect([...mp3]).toEqual([0xff, 0xfb, 0x90, 0x64, 0x00]);
    expect(mp3[0]).toBe(0xff);
    expect((mp3[1] as number) & 0xe0).toBe(0xe0);
    expect(startsWithMp3Sync(mp3)).toBe(true);
  });

  it("accepts an ID3 tag and rejects data without sync", () => {
    expect(startsWithMp3Sync(Uint8Array.from([0x49, 0x44, 0x33, 0x03]))).toBe(
      true,
    );
    expect(startsWithMp3Sync(Uint8Array.from([0x00, 0x00, 0x12]))).toBe(false);
    expect(() => mp3FromSoundData(Uint8Array.from([0, 0]))).toThrow();
  });
});

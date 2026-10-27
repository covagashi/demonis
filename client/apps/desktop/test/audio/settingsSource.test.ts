import { afterEach, describe, expect, it, vi } from "vitest";

import {
  setAudioSettingsSource,
  subscribeSettingsAudio,
} from "../../src/renderer/audio/settingsSource";
import { DEFAULT_AUDIO_SETTINGS } from "../../src/renderer/audio/types";
import { createWebAudioDeps } from "../../src/renderer/audio/webAudio";

afterEach(() => setAudioSettingsSource(null));

describe("audio settings source", () => {
  it("defaults, then follows a replaced source", () => {
    const seen: number[] = [];
    subscribeSettingsAudio((a) => seen.push(a.master));
    expect(seen).toEqual([DEFAULT_AUDIO_SETTINGS.master]);
    let current = { ...DEFAULT_AUDIO_SETTINGS, master: 5 };
    let notify = () => undefined as void;
    setAudioSettingsSource({
      get: () => current,
      subscribe: (cb) => {
        notify = cb;
        return () => undefined;
      },
    });
    current = { ...current, master: 9 };
    notify();
    expect(seen).toEqual([80, 5, 9]);
  });
});

describe("web audio deps", () => {
  it("fetches and decodes through the context", async () => {
    const decode = vi.fn(async () => "decoded");
    class Ctx {
      decodeAudioData = decode;
    }
    const deps = createWebAudioDeps({
      AudioContext: Ctx as never,
      fetch: (async () =>
        ({
          ok: true,
          arrayBuffer: async () => new ArrayBuffer(1),
        }) as Response) as never,
      setTimeout,
      clearTimeout,
      Audio: class {} as never,
      performance,
    });
    expect(await deps.fetchBuffer("dca://assets/audio/x.mp3")).toBe("decoded");
  });
});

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

  it("music element streams its url unless streamMusic is off", () => {
    const urls: Array<string | undefined> = [];
    class FakeAudio {
      preload = "";
      constructor(url?: string) {
        urls.push(url);
      }
    }
    const win = {
      AudioContext: class {} as never,
      fetch: (async () => new Response()) as never,
      setTimeout,
      clearTimeout,
      Audio: FakeAudio as never,
      performance,
    };
    const live = createWebAudioDeps(win).createMediaElement("dca://m.mp3");
    const silent = createWebAudioDeps(win, {
      streamMusic: false,
    }).createMediaElement("dca://m.mp3");
    expect(urls).toEqual(["dca://m.mp3", undefined]);
    expect((live as unknown as FakeAudio).preload).toBe("auto");
    expect((silent as unknown as FakeAudio).preload).toBe("none");
  });
});

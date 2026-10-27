/** Dependencias reales de Web Audio para `createAudioManager` (el renderer; sin Electron). */

import type { AudioClock, AudioContextLike, MediaElementLike } from "./types";

export interface WebAudioDeps {
  context: AudioContextLike;
  fetchBuffer(url: string): Promise<unknown>;
  createMediaElement(url: string): MediaElementLike;
  clock: AudioClock;
}

export function createWebAudioDeps(
  win: Pick<typeof globalThis, "AudioContext" | "fetch" | "setTimeout"> & {
    clearTimeout: typeof globalThis.clearTimeout;
    Audio: typeof Audio;
    performance: Pick<Performance, "now">;
  } = globalThis as never,
): WebAudioDeps {
  const context = new win.AudioContext();
  return {
    context: context as unknown as AudioContextLike,
    async fetchBuffer(url) {
      const res = await win.fetch(url);
      if (!res.ok) throw new Error(`audio ${res.status}: ${url}`);
      return context.decodeAudioData(await res.arrayBuffer());
    },
    createMediaElement(url) {
      const el = new win.Audio(url);
      el.preload = "auto";
      return el;
    },
    clock: {
      now: () => win.performance.now(),
      setTimeout: (cb, ms) => win.setTimeout(cb, ms),
      clearTimeout: (h) => win.clearTimeout(h as never),
    },
  };
}

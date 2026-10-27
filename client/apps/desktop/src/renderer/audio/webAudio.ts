/** Dependencias reales de Web Audio para `createAudioManager` (el renderer; sin Electron). */

import type { AudioClock, AudioContextLike, MediaElementLike } from "./types";

export interface WebAudioDeps {
  context: AudioContextLike;
  fetchBuffer(url: string): Promise<unknown>;
  createMediaElement(url: string): MediaElementLike;
  clock: AudioClock;
}

export interface WebAudioOptions {
  /**
   * `false` = la música no se descarga: el `<audio>` nace sin `src` y su `play()` falla en
   * silencio, pero el `AudioManager` sigue llevando qué música toca (`stats()`). Solo en modo de
   * pruebas: el streaming del `<audio>` en bucle deja abierta una petición `dca:` y las capturas
   * que esperan `networkidle` no terminarían nunca.
   */
  streamMusic?: boolean;
}

export function createWebAudioDeps(
  win: Pick<typeof globalThis, "AudioContext" | "fetch" | "setTimeout"> & {
    clearTimeout: typeof globalThis.clearTimeout;
    Audio: typeof Audio;
    performance: Pick<Performance, "now">;
  } = globalThis as never,
  options: WebAudioOptions = {},
): WebAudioDeps {
  const streamMusic = options.streamMusic ?? true;
  const context = new win.AudioContext();
  return {
    context: context as unknown as AudioContextLike,
    async fetchBuffer(url) {
      const res = await win.fetch(url);
      if (!res.ok) throw new Error(`audio ${res.status}: ${url}`);
      return context.decodeAudioData(await res.arrayBuffer());
    },
    createMediaElement(url) {
      if (!streamMusic) {
        const silent = new win.Audio();
        silent.preload = "none";
        return silent;
      }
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

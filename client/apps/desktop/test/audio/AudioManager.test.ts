import { describe, expect, it } from "vitest";

import { createAudioManager } from "../../src/renderer/audio/AudioManager";
import {
  type AudioSettings,
  DEFAULT_AUDIO_SETTINGS,
} from "../../src/renderer/audio/types";
import { FakeClock, FakeContext, FakeMedia, makeIndex } from "./support";

function setup(
  over: Partial<AudioSettings> = {},
  gate: (s: string, b: string) => boolean = () => true,
) {
  const context = new FakeContext();
  const clock = new FakeClock(context);
  const media: FakeMedia[] = [];
  const fetched: string[] = [];
  const audio = createAudioManager({
    context,
    clock,
    index: makeIndex(),
    settings: { ...DEFAULT_AUDIO_SETTINGS, ...over },
    gate,
    random: () => 0,
    fetchBuffer: async (url) => {
      fetched.push(url);
      return { url };
    },
    createMediaElement: (url) => {
      const m = new FakeMedia(url);
      media.push(m);
      return m;
    },
  });
  return { audio, context, clock, media, fetched };
}

describe("AudioManager", () => {
  it("music only follows primary map", () => {
    const { audio } = setup();
    audio.setSessions({ primaryId: "h1", activeId: "h2" });
    audio.setMap("h2", { musicId: 4, ambianceId: 0 });
    expect(audio.stats().music).toBeNull();
    audio.setMap("h1", { musicId: 3, ambianceId: 0 });
    expect(audio.stats().music).toBe(3);
    audio.setMap("h2", { musicId: 4, ambianceId: 0 });
    expect(audio.stats().music).toBe(3);
  });

  it("unlock resumes the context and retries the music", () => {
    const { audio, context, media } = setup();
    audio.setMap("h1", { musicId: 3, ambianceId: 0 });
    const resumed = context.resumes;
    audio.unlock();
    expect(context.resumes).toBe(resumed + 1);
    expect(media[0]?.plays).toBe(2);
    audio.dispose();
    audio.unlock();
    expect(context.resumes).toBe(resumed + 1);
  });

  it("sfx from inactive session is dropped", async () => {
    const { audio, context } = setup({}, (s) => s === "h2");
    audio.setSessions({ primaryId: "h1", activeId: "h2" });
    expect(await audio.playSfx("h1", 5)).toBe(false);
    expect(context.sources).toHaveLength(0);
    expect(audio.stats().dropped).toBe(1);
    expect(await audio.playSfx("h2", 5)).toBe(true);
    expect(audio.stats().voices).toBe(1);
  });

  it("same music does not restart", () => {
    const { audio, media } = setup();
    audio.setMap("h1", { musicId: 3, ambianceId: 0 });
    audio.setMap("h1", { musicId: 3, ambianceId: 0 });
    audio.setMap("h1", { musicId: 0, ambianceId: 0 });
    expect(media).toHaveLength(1);
    expect(media[0]?.plays).toBe(1);
    expect(media[0]?.loop).toBe(true);
    expect(media[0]?.url).toBe("dca://assets/audio/music/loc_a.mp3");
    expect(audio.stats().music).toBe(3);
  });

  it("crossfade lasts 1500ms", () => {
    const { audio, context, clock, media } = setup();
    audio.setMap("h1", { musicId: 3, ambianceId: 0 });
    context.currentTime = 10;
    clock.time = 10_000;
    const before = context.gains.length;
    audio.setMap("h1", { musicId: 4, ambianceId: 0 });
    const fresh = context.gains.slice(before);
    const incoming = fresh[0];
    const ramp = incoming?.gain.events.find((e) => e.kind === "ramp");
    expect(ramp).toBeDefined();
    expect((ramp?.time ?? 0) - (ramp?.at ?? 0)).toBeCloseTo(1.5, 6);
    expect(ramp?.value).toBeCloseTo(1.2, 6);
    // La anterior baja a 0 en el mismo tiempo y se para al terminar.
    const outgoing = context.gains.find(
      (g) =>
        g.gain.events.some((e) => e.kind === "ramp" && e.value === 0) &&
        g !== incoming,
    );
    const out = outgoing?.gain.events.find((e) => e.kind === "ramp");
    expect((out?.time ?? 0) - (out?.at ?? 0)).toBeCloseTo(1.5, 6);
    expect(media[0]?.paused).toBe(false);
    clock.advance(1499);
    expect(media[0]?.paused).toBe(false);
    clock.advance(1);
    expect(media[0]?.paused).toBe(true);
    expect(media[1]?.paused).toBe(false);
  });

  it("mute music keeps slider value", () => {
    const { audio } = setup({ music: 42 });
    expect(audio.stats().gains.music).toBeCloseTo(0.42, 6);
    audio.applySettings({
      ...DEFAULT_AUDIO_SETTINGS,
      music: 42,
      muteMusic: true,
    });
    expect(audio.stats().gains.music).toBe(0);
    audio.applySettings({ ...DEFAULT_AUDIO_SETTINGS, music: 42 });
    expect(audio.stats().gains.music).toBeCloseTo(0.42, 6);
    audio.applySettings({
      ...DEFAULT_AUDIO_SETTINGS,
      sfx: 30,
      muteSounds: true,
    });
    expect(audio.stats().gains.fx).toBe(0);
    expect(audio.stats().gains.sfx).toBeCloseTo(0.3, 6);
  });

  it("volume 150 gives gain 1.5", async () => {
    const { audio, context } = setup({ master: 100, sfx: 100 });
    await audio.playSfx("h1", 150);
    const source = context.sources[0];
    const voiceGain = source?.outputs[0] as unknown as {
      gain: { value: number };
    };
    expect(voiceGain.gain.value).toBe(1.5);
    const s = audio.stats();
    expect(s.gains.master * s.gains.sfx * voiceGain.gain.value).toBe(1.5);
  });

  it("voice limit drops oldest", async () => {
    const { audio, context } = setup();
    for (let id = 1; id <= 24; id += 1) await audio.playSfx("h1", id);
    expect(audio.stats().voices).toBe(24);
    await audio.playSfx("h1", 25);
    expect(audio.stats().voices).toBe(24);
    expect(context.sources[0]?.stopped).toBe(true);
    expect(context.sources[1]?.stopped).toBe(false);
    expect(audio.stats().cut).toBe(1);
  });

  it("same effect is not repeated before 50ms", async () => {
    const { audio, clock } = setup();
    expect(await audio.playSfx("h1", 5)).toBe(true);
    clock.advance(49);
    expect(await audio.playSfx("h1", 5)).toBe(false);
    clock.advance(1);
    expect(await audio.playSfx("h1", 5)).toBe(true);
    expect(audio.stats().throttled).toBe(1);
  });

  it("unfocused mutes master when enabled", () => {
    const off = setup({ master: 80, muteWhenUnfocused: false });
    off.audio.setFocused(false);
    expect(off.audio.stats().gains.master).toBeCloseTo(0.8, 6);
    const on = setup({ master: 80, muteWhenUnfocused: true });
    on.audio.setFocused(false);
    expect(on.audio.stats().gains.master).toBe(0);
    on.audio.setFocused(true);
    expect(on.audio.stats().gains.master).toBeCloseTo(0.8, 6);
  });

  it("counts unknown sounds and caches buffers (LRU 64)", async () => {
    const { audio, fetched } = setup();
    expect(await audio.playSfx("h1", "NOPE")).toBe(false);
    expect(audio.stats().unknown).toBe(1);
    await audio.playSfx("h1", 1);
    expect(fetched).toEqual(["dca://assets/audio/fx/fx_1.mp3"]);
    expect(audio.stats().cachedBuffers).toBe(1);
  });

  it("ambiance follows active session, crossfades 800ms and plays noises", async () => {
    const { audio, context, clock } = setup();
    audio.setSessions({ primaryId: "h1", activeId: "h1" });
    audio.setMap("h1", { musicId: 0, ambianceId: 1 });
    audio.setMap("h2", { musicId: 0, ambianceId: 2 });
    expect(audio.stats().ambiance).toBe(1);
    clock.advance(10_000);
    await Promise.resolve();
    await Promise.resolve();
    // fondo (bucle) + un ruido
    expect(context.sources.some((s) => s.loop && s.started)).toBe(true);
    expect(audio.stats().voices).toBe(1);
    const gainsBefore = context.gains.length;
    audio.setSessions({ primaryId: "h1", activeId: "h2" });
    expect(audio.stats().ambiance).toBe(2);
    const incoming = context.gains[gainsBefore];
    const ramp = incoming?.gain.events.find((e) => e.kind === "ramp");
    expect((ramp?.time ?? 0) - (ramp?.at ?? 0)).toBeCloseTo(0.8, 6);
    // Sin mapa con ambiente la sesión visible calla el ambiente.
    audio.setMap("h2", { musicId: 0, ambianceId: 0 });
    expect(audio.stats().ambiance).toBeNull();
  });
});

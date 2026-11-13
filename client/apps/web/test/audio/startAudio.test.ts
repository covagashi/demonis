// @vitest-environment jsdom
import { type AudioIndex, createFakeClock } from "@dc/game-core";
import { createSettingsStore, installSettingsStore } from "@dc/ui";
import type { ActorAnimEvent } from "@dc/world";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AudioManager } from "../../src/renderer/audio/AudioManager";
import {
  audioSettingsFromStore,
  setAudioWorldView,
  startAudio,
} from "../../src/renderer/audio/startAudio";
import type { AudioSettings } from "../../src/renderer/audio/types";
import type { SessionRegistry } from "../../src/renderer/session/registry";

afterEach(() => installSettingsStore(undefined));

function fakeManager() {
  const applied: AudioSettings[] = [];
  const focus: boolean[] = [];
  const sfx: Array<[string, unknown]> = [];
  const unlocks = { count: 0 };
  const manager = {
    playSfx: async (id: string, sound: unknown) => {
      sfx.push([id, sound]);
      return true;
    },
    playUi: async () => true,
    setMap: () => {},
    setSessions: () => {},
    applySettings: (a: AudioSettings) => applied.push(a),
    setFocused: (f: boolean) => focus.push(f),
    unlock: () => {
      unlocks.count += 1;
    },
    dispose: () => {},
  } as unknown as AudioManager;
  return { manager, applied, focus, sfx, unlocks };
}

const registry = {
  ids: () => [],
  get: () => undefined,
  subscribe: () => () => undefined,
  active: () => undefined,
} as unknown as SessionRegistry;

describe("startAudio", () => {
  it("audio settings follow the store, turn sound included", async () => {
    const store = createSettingsStore(undefined, createFakeClock());
    installSettingsStore(store);
    const fake = fakeManager();
    const run = await startAudio({
      assetsBaseUrl: "dca://assets/",
      registry,
      heroes: null,
      loadIndex: async () => ({}) as AudioIndex,
      createManager: () => fake.manager,
    });
    expect(run).not.toBeNull();
    expect(fake.applied.at(-1)).toMatchObject({
      master: 80,
      turnStartSound: true,
    });
    store.set("audio.master", 33);
    store.set("combat.turnStartSound", false);
    expect(fake.applied.at(-1)).toMatchObject({
      master: 33,
      turnStartSound: false,
    });
    expect(audioSettingsFromStore().music).toBe(60);
    run?.stop();
  });

  it("the first click or key unlocks the audio, once", async () => {
    const fake = fakeManager();
    const run = await startAudio({
      assetsBaseUrl: "dca://assets/",
      registry,
      heroes: null,
      loadIndex: async () => ({}) as AudioIndex,
      createManager: () => fake.manager,
    });
    expect(fake.unlocks.count).toBe(0);
    window.dispatchEvent(new Event("keydown"));
    window.dispatchEvent(new Event("pointerdown"));
    expect(fake.unlocks.count).toBe(1);
    run?.stop();
  });

  it("un pointerdown de dedo espera al touchend (Safari de iOS) y desbloquea una vez", async () => {
    const fake = fakeManager();
    const run = await startAudio({
      assetsBaseUrl: "dca://assets/",
      registry,
      heroes: null,
      loadIndex: async () => ({}) as AudioIndex,
      createManager: () => fake.manager,
    });
    const touchDown = new Event("pointerdown");
    Object.defineProperty(touchDown, "pointerType", { value: "touch" });
    window.dispatchEvent(touchDown);
    expect(fake.unlocks.count).toBe(0);
    window.dispatchEvent(new Event("touchend"));
    expect(fake.unlocks.count).toBe(1);
    window.dispatchEvent(new Event("touchend"));
    expect(fake.unlocks.count).toBe(1);
    run?.stop();
  });

  it("window focus and blur reach setFocused", async () => {
    const fake = fakeManager();
    const run = await startAudio({
      assetsBaseUrl: "dca://assets/",
      registry,
      heroes: null,
      loadIndex: async () => ({}) as AudioIndex,
      createManager: () => fake.manager,
    });
    window.dispatchEvent(new Event("blur"));
    window.dispatchEvent(new Event("focus"));
    expect(fake.focus).toEqual([false, true]);
    run?.stop();
  });

  it("world view sound events play through the bridge", async () => {
    const fake = fakeManager();
    const run = await startAudio({
      assetsBaseUrl: "dca://assets/",
      registry,
      heroes: null,
      loadIndex: async () => ({}) as AudioIndex,
      createManager: () => fake.manager,
    });
    let emit: (e: ActorAnimEvent) => void = () => {};
    setAudioWorldView({
      onActorAnimEvent: (cb) => {
        emit = cb;
        return () => {};
      },
    });
    emit({ type: "sound", soundId: "hit" } as unknown as ActorAnimEvent);
    expect(fake.sfx).toHaveLength(1);
    setAudioWorldView(null);
    run?.stop();
  });

  it("a missing index leaves the app silent with a warning", async () => {
    const warn = vi.fn();
    const run = await startAudio({
      assetsBaseUrl: "dca://assets/",
      registry,
      heroes: null,
      loadIndex: async () => {
        throw new Error("404");
      },
      warn,
    });
    expect(run).toBeNull();
    expect(warn).toHaveBeenCalled();
  });
});

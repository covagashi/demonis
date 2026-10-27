import { createFakeClock, DEFAULT_SETTINGS } from "@dc/game-core";
import { describe, expect, it, vi } from "vitest";

import { createSettingsStore, type SettingsBridge } from "../../src/index";

function fakeBridge(initial: unknown, setError?: string) {
  let disk: unknown = initial;
  const set = vi.fn(async (_key: "settings", value: unknown) => {
    if (setError !== undefined) throw new Error(setError);
    disk = JSON.parse(JSON.stringify(value));
  });
  const get = vi.fn(async () => disk);
  const bridge = { store: { get, set } } as unknown as SettingsBridge;
  return { bridge, set, get, disk: () => disk };
}

describe("settings store", () => {
  it("loads once and migrates legacy keys", async () => {
    const f = fakeBridge({ chat: { showTime: true } });
    const store = createSettingsStore(f.bridge, createFakeClock());
    await store.load();
    await store.load();
    expect(f.get).toHaveBeenCalledTimes(1);
    expect(store.get().chat.timestamps).toBe(true);
    expect(store.status().loaded).toBe(true);
  });

  it("settings store debounces writes 300ms", async () => {
    const clock = createFakeClock();
    const f = fakeBridge({
      rememberedAccount: "ana",
      fight: { creatures: true },
    });
    const store = createSettingsStore(f.bridge, clock);
    await store.load();
    const seen = vi.fn();
    store.subscribe(seen);
    expect(store.set("audio.music", 10)).toEqual({ ok: true });
    expect(store.get().audio.music).toBe(10);
    expect(seen).toHaveBeenCalledTimes(1);
    clock.advance(200);
    store.set("audio.music", 20);
    store.set("audio.sfx", 30);
    clock.advance(299);
    await Promise.resolve();
    expect(f.set).not.toHaveBeenCalled();
    clock.advance(1);
    await store.flush();
    expect(f.set).toHaveBeenCalledTimes(1);
    const written = f.disk() as Record<string, unknown>;
    expect((written.audio as Record<string, number>).music).toBe(20);
    expect((written.audio as Record<string, number>).sfx).toBe(30);
    expect(written.rememberedAccount).toBe("ana");
    expect(written.version).toBe(1);
  });

  it("never overwrites rememberedAccount changed by the login", async () => {
    const clock = createFakeClock();
    const f = fakeBridge({ rememberedAccount: "ana" });
    const store = createSettingsStore(f.bridge, clock);
    await store.load();
    await f.bridge.store.set("settings", { rememberedAccount: "luis" });
    store.set("audio.music", 5);
    clock.advance(300);
    await store.flush();
    expect((f.disk() as Record<string, unknown>).rememberedAccount).toBe(
      "luis",
    );
  });

  it("rejects invalid values without changing anything", async () => {
    const clock = createFakeClock();
    const f = fakeBridge(undefined);
    const store = createSettingsStore(f.bridge, clock);
    await store.load();
    const before = store.get();
    const r = store.set("audio.master", 101);
    expect(r).toEqual({
      ok: false,
      error: { path: "audio.master", reason: "invalid value" },
    });
    expect(store.get()).toBe(before);
    const unknown = store.set("audio.nope" as "audio.music", 1);
    expect(unknown.ok).toBe(false);
    clock.advance(1000);
    await store.flush();
    expect(f.set).not.toHaveBeenCalled();
  });

  it("settings store keeps defaults on corrupt file", async () => {
    const clock = createFakeClock();
    const f = fakeBridge(undefined, "corrupt");
    const store = createSettingsStore(f.bridge, clock);
    await store.load();
    expect(store.get()).toEqual(DEFAULT_SETTINGS);
    store.set("audio.music", 10);
    clock.advance(300);
    await store.flush();
    expect(f.set).toHaveBeenCalledTimes(1);
    expect(store.corrupt).toBe(true);
    store.set("audio.music", 11);
    clock.advance(300);
    await store.flush();
    expect(f.set).toHaveBeenCalledTimes(1);
  });

  it("does not write when the read itself reports a corrupt file", async () => {
    const clock = createFakeClock();
    const f = fakeBridge(undefined);
    f.get.mockRejectedValueOnce(new Error("corrupt"));
    const store = createSettingsStore(f.bridge, clock);
    await store.load();
    expect(store.corrupt).toBe(true);
    store.set("audio.music", 10);
    clock.advance(300);
    await store.flush();
    expect(f.set).not.toHaveBeenCalled();
  });

  it("resets a section or everything but the remembered account", async () => {
    const clock = createFakeClock();
    const f = fakeBridge({
      rememberedAccount: "ana",
      audio: { music: 1 },
      chat: { opacity: 30 },
    });
    const store = createSettingsStore(f.bridge, clock);
    await store.load();
    store.reset("audio");
    expect(store.get().audio).toEqual(DEFAULT_SETTINGS.audio);
    expect(store.get().chat.opacity).toBe(30);
    store.reset();
    expect(store.get().chat.opacity).toBe(70);
    expect(store.get().rememberedAccount).toBe("ana");
  });

  it("works in memory without a bridge", () => {
    const store = createSettingsStore(undefined, createFakeClock());
    expect(store.set("display.showGrid", true)).toEqual({ ok: true });
    expect(store.get().display.showGrid).toBe(true);
  });
});

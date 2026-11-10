// @vitest-environment jsdom
import { createFakeClock, createInitialState } from "@dc/game-core";
import {
  createSettingsStore,
  getShortcutHandler,
  installSettingsStore,
  type SettingsStore,
} from "@dc/ui";
import type { WorldView } from "@dc/world";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { WorldHost } from "../../src/renderer/world/WorldHost";

let store: SettingsStore;

beforeEach(() => {
  store = createSettingsStore(undefined, createFakeClock());
  installSettingsStore(store);
});

afterEach(() => {
  cleanup();
  installSettingsStore(undefined);
});

/** Vista falsa que apunta las llamadas que interesan a los ajustes. */
function fakeView() {
  const calls: Array<[string, unknown]> = [];
  const view = {
    mount: async () => {},
    showSession: () => {},
    apply: () => {},
    sceneReady: async () => {},
    setGridVisible: (on: boolean) => calls.push(["grid", on]),
    setFpsCap: (cap: number) => calls.push(["fps", cap]),
    setRenderScale: (v: number) => calls.push(["scale", v]),
    setDecorAnimations: (on: boolean) => calls.push(["decor", on]),
    setSpellEffects: (on: boolean) => calls.push(["spells", on]),
    setFightAnimations: (on: boolean) => calls.push(["fightAnimations", on]),
    showOverheads: () => {},
    setPaused: (on: boolean) => calls.push(["paused", on]),
    renderInfo: () => null,
    setActorOptions: (o: unknown) => calls.push(["actors", o]),
    setDaylight: () => {},
    setTacticMode: () => {},
    setHighlights: () => {},
    setCursor: () => {},
    flashCells: () => {},
    destroy: () => {},
    on: () => () => {},
    onActorAnimEvent: () => () => {},
    fx: {},
  } as unknown as WorldView;
  return { view, calls };
}

async function mount() {
  const fake = fakeView();
  render(
    <WorldHost
      state={createInitialState("h1")}
      assetsBaseUrl="dca://assets/"
      onRetry={() => {}}
      createView={() => fake.view}
      createLibrary={() =>
        ({
          ready: async () => {},
          setCacheBudget: (b: number) => fake.calls.push(["budget", b]),
        }) as never
      }
      createSprites={() => undefined as never}
      createModernDecor={() => undefined as never}
      animate={false}
    />,
  );
  await act(async () => {
    await new Promise((r) => setTimeout(r, 5));
  });
  return fake.calls;
}

const last = (calls: Array<[string, unknown]>, name: string) =>
  [...calls].reverse().find(([n]) => n === name)?.[1];

describe("WorldHost settings", () => {
  it("showGrid setting toggles world grid", async () => {
    const calls = await mount();
    expect(last(calls, "grid")).toBe(false);
    await act(async () => {
      store.set("display.showGrid", true);
    });
    expect(last(calls, "grid")).toBe(true);
    await act(async () => {
      store.set("display.showGrid", false);
    });
    expect(last(calls, "grid")).toBe(false);
  });

  it("fpsCap 30 sets ticker max fps", async () => {
    const calls = await mount();
    expect(last(calls, "fps")).toBe(60);
    await act(async () => {
      store.set("display.fpsCap", 30);
    });
    expect(last(calls, "fps")).toBe(30);
    await act(async () => {
      store.set("display.fpsCap", 0);
    });
    expect(last(calls, "fps")).toBe(0);
  });

  it("sprint 38 graphics settings reach the view and the tile cache", async () => {
    const calls = await mount();
    expect(last(calls, "scale")).toBe(1);
    expect(last(calls, "decor")).toBe(true);
    expect(last(calls, "spells")).toBe(true);
    expect(last(calls, "budget")).toBe(256 * 1024 * 1024);
    expect(last(calls, "paused")).toBe(false);
    await act(async () => {
      store.set("display.renderScale", 0.5);
      store.set("display.decorAnimations", false);
      store.set("combat.spellEffects", false);
      store.set("display.textureMemory", 128);
    });
    expect(last(calls, "scale")).toBe(0.5);
    expect(last(calls, "decor")).toBe(false);
    expect(last(calls, "spells")).toBe(false);
    expect(last(calls, "budget")).toBe(128 * 1024 * 1024);
  });

  it("a hidden tab pauses the view", async () => {
    const calls = await mount();
    const hidden = Object.getOwnPropertyDescriptor(
      Document.prototype,
      "hidden",
    );
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => true,
    });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(last(calls, "paused")).toBe(true);
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => false,
    });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(last(calls, "paused")).toBe(false);
    if (hidden !== undefined) delete (document as { hidden?: boolean }).hidden;
  });

  it("showAllMonsters setting sets viewAllMonstersInGroup", async () => {
    const calls = await mount();
    expect(last(calls, "actors")).toEqual({ ghostView: false });
    await act(async () => {
      store.set("display.showAllMonsters", true);
    });
    expect(last(calls, "actors")).toEqual({ viewAllMonstersInGroup: true });
  });

  it("transparentPlayers and fightAnimations reach the view (sprint 51, H46)", async () => {
    const calls = await mount();
    expect(last(calls, "fightAnimations")).toBe(true);
    await act(async () => {
      store.set("display.transparentPlayers", true);
      store.set("combat.fightAnimations", false);
    });
    expect(last(calls, "actors")).toEqual({ ghostView: true });
    expect(last(calls, "fightAnimations")).toBe(false);
  });

  it("toggleGrid key flips display.showGrid in the store", async () => {
    const calls = await mount();
    await act(async () => {
      getShortcutHandler("toggleGrid")?.handler(new KeyboardEvent("keydown"));
    });
    expect(store.get().display.showGrid).toBe(true);
    expect(last(calls, "grid")).toBe(true);
  });

  it("toggleCoords key flips display.showCoords in the store", async () => {
    await mount();
    expect(store.get().display.showCoords).toBe(true);
    await act(async () => {
      getShortcutHandler("toggleCoords")?.handler(new KeyboardEvent("keydown"));
    });
    expect(store.get().display.showCoords).toBe(false);
  });
});

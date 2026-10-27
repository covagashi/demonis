// @vitest-environment jsdom
import { createFakeClock, createInitialState } from "@dc/game-core";
import {
  ContextMenuProvider,
  createSettingsStore,
  installSettingsStore,
  SessionProvider,
} from "@dc/ui";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const seen = vi.hoisted(() => ({ dayNight: [] as unknown[] }));

vi.mock("../../src/renderer/world/WorldHost", () => ({
  WorldHost: (props: { dayNight?: boolean }) => {
    seen.dayNight.push(props.dayNight);
    return <div />;
  },
}));

const { ActiveWorld } = await import("../../src/renderer/world/ActiveWorld");
const { fakeSource } = await import("./shell/harness");

afterEach(() => {
  cleanup();
  installSettingsStore(undefined);
  seen.dayNight = [];
});

describe("ActiveWorld settings", () => {
  it("dayNight setting reaches WorldHost", async () => {
    const store = createSettingsStore(undefined, createFakeClock());
    installSettingsStore(store);
    render(
      <SessionProvider source={fakeSource(createInitialState("h1"))}>
        <ContextMenuProvider>
          <ActiveWorld
            assetsBaseUrl="dca://assets/"
            lang={{}}
            showPerf={false}
          />
        </ContextMenuProvider>
      </SessionProvider>,
    );
    expect(seen.dayNight.at(-1)).toBe(true);
    await act(async () => {
      store.set("display.dayNight", false);
    });
    expect(seen.dayNight.at(-1)).toBe(false);
  });
});

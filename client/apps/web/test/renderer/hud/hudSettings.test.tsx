// @vitest-environment jsdom
import { createFakeClock, type SessionState } from "@dc/game-core";
import {
  createSettingsStore,
  installSettingsStore,
  type SettingsStore,
} from "@dc/ui";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Doble de `ChatPanel` y `MapInfo`: recogen las propiedades que el HUD saca de los ajustes.
const seen = vi.hoisted(() => ({
  chat: null as Record<string, unknown> | null,
  map: null as Record<string, unknown> | null,
}));

vi.mock("@dc/ui", async (importOriginal) => {
  const real = await importOriginal<typeof import("@dc/ui")>();
  return {
    ...real,
    ChatPanel: (props: Record<string, unknown>) => {
      seen.chat = props;
      return <aside />;
    },
    MapInfo: (props: Record<string, unknown>) => {
      seen.map = props;
      return <div />;
    },
  };
});

const { ActiveHudLeft } = await import("../../../src/renderer/hud/ActiveHud");
const { AppShell } = await import("../../../src/renderer/shell/AppShell");
const { fakeServices, fakeSource, stateWith } = await import(
  "../shell/harness"
);

let store: SettingsStore;

beforeEach(() => {
  store = createSettingsStore(undefined, createFakeClock());
  installSettingsStore(store);
  seen.chat = null;
  seen.map = null;
});

afterEach(() => {
  cleanup();
  installSettingsStore(undefined);
});

async function mount(state: SessionState = stateWith("world", {})) {
  const services = fakeServices();
  const result = render(
    <AppShell
      source={fakeSource(state)}
      services={services}
      world={<div />}
      hudLeft={<ActiveHudLeft lang={services.lang} />}
      fixedScale
    />,
  );
  await act(async () => {});
  return result;
}

describe("ActiveHudLeft settings", () => {
  it("chat.timestamps feeds showTime in the chat panel", async () => {
    await mount();
    expect(seen.chat?.showTime).toBe(false);
    await act(async () => {
      store.set("chat.timestamps", true);
    });
    expect(seen.chat?.showTime).toBe(true);
  });

  it("chat.generalWarned is read and written through the store", async () => {
    await mount();
    expect(seen.chat?.generalWarned).toBe(false);
    await act(async () => {
      (seen.chat as { onGeneralWarned: () => void }).onGeneralWarned();
    });
    expect(store.get().chat.generalWarned).toBe(true);
    expect(seen.chat?.generalWarned).toBe(true);
  });

  it("chat.opacity sets --chat-opacity on the chat container", async () => {
    const { container } = await mount();
    const box = () =>
      container.querySelector<HTMLElement>('[data-hud="chat"]') as HTMLElement;
    expect(box().style.getPropertyValue("--chat-opacity")).toBe("70");
    await act(async () => {
      store.set("chat.opacity", 35);
    });
    expect(box().style.getPropertyValue("--chat-opacity")).toBe("35");
  });

  it("showCoords setting reaches MapInfo", async () => {
    await mount();
    expect(seen.map?.showCoords).toBe(true);
    await act(async () => {
      store.set("display.showCoords", false);
    });
    expect(seen.map?.showCoords).toBe(false);
  });
});

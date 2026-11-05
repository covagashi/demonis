// @vitest-environment jsdom
/**
 * Revisión final del sprint 30: la ventana «Opciones» de la app usa el `AudioManager` que arranca
 * `startAudio` («Probar sonido» toca `CLICK` por el bus de interfaz) y, sin audio, avisa de que no
 * hay salida.
 */

import type { AudioIndex, SessionState } from "@dc/game-core";
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AudioManager } from "../../../src/renderer/audio/AudioManager";
import {
  getAudioManager,
  startAudio,
} from "../../../src/renderer/audio/startAudio";
import { OptionsHost } from "../../../src/renderer/panels/OptionsHost";
import { setWindowOpen } from "../../../src/renderer/panels/windowStore";
import type { SessionRegistry } from "../../../src/renderer/session/registry";
import {
  fakeServices,
  fakeSource,
  renderShell,
  stateWith,
} from "../shell/harness";

afterEach(() => {
  cleanup();
  setWindowOpen("options", false);
});

const registry = {
  ids: () => [],
  get: () => undefined,
  subscribe: () => () => undefined,
  active: () => undefined,
} as unknown as SessionRegistry;

function world(): SessionState {
  return stateWith(
    "world",
    {},
    { character: { id: 1, name: "Dcuno", classId: 1, level: 1 } as never },
  );
}

async function openOptionsOnSound(): Promise<void> {
  await renderShell(fakeSource(world()), fakeServices(), <div />, {
    hudWindows: <OptionsHost />,
  });
  act(() => setWindowOpen("options", true));
  fireEvent.click(screen.getByRole("tab", { name: "Sonido" }));
}

describe("OptionsHost audio", () => {
  it("OptionsHost test sound plays CLICK through the running AudioManager", async () => {
    const playUi = vi.fn(async () => true);
    const manager = {
      playUi,
      playSfx: async () => true,
      setMap: () => {},
      setSessions: () => {},
      applySettings: () => {},
      setFocused: () => {},
      dispose: () => {},
    } as unknown as AudioManager;
    const run = await startAudio({
      assetsBaseUrl: "dca://assets/",
      registry,
      heroes: null,
      loadIndex: async () => ({}) as AudioIndex,
      createManager: () => manager,
    });
    expect(getAudioManager()).toBe(manager);
    await openOptionsOnSound();
    expect(screen.queryByText("No hay salida de audio")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Probar sonido" }));
    expect(playUi).toHaveBeenCalledWith("CLICK");
    act(() => run?.stop());
    expect(getAudioManager()).toBeNull();
    expect(screen.getByText("No hay salida de audio")).toBeTruthy();
  });
});

import { createFakeClock } from "@dc/game-core";
import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import {
  createSettingsStore,
  installSettingsStore,
  setSetting,
  useSetting,
  useSettings,
} from "../../src/index";

function Probe() {
  const music = useSetting("audio.music");
  const all = useSettings();
  return (
    <p data-testid="p">
      {music}:{all.audio.sfx}
    </p>
  );
}

describe("useSetting", () => {
  afterEach(() => installSettingsStore(undefined));

  it("uses in-memory defaults without an installed store and re-renders on change", () => {
    const view = render(<Probe />);
    expect(view.getByTestId("p").textContent).toBe("60:80");
    act(() => {
      setSetting("audio.music", 33);
    });
    expect(view.getByTestId("p").textContent).toBe("33:80");
    act(() => {
      setSetting("audio.music", 60);
    });
  });

  it("follows an installed store", () => {
    const view = render(<Probe />);
    const store = createSettingsStore(undefined, createFakeClock());
    store.set("audio.sfx", 5);
    act(() => installSettingsStore(store));
    expect(view.getByTestId("p").textContent).toBe("60:5");
    act(() => {
      store.set("audio.music", 7);
    });
    expect(view.getByTestId("p").textContent).toBe("7:5");
  });
});

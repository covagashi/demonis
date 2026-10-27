import { createFakeClock } from "@dc/game-core";
import { describe, expect, it } from "vitest";
import { createSettingsStore, installSettingsStore } from "../src/index";
import { computeUiScale, resolveUiScale, startUiScale } from "../src/scale";

describe("scale", () => {
  it("scale: computes 1 at 1280x800", () => {
    expect(computeUiScale(1280, 800)).toBe(1);
    expect(computeUiScale(1920, 1200)).toBe(1.5);
    // Manda la dimensión más ajustada.
    expect(computeUiScale(1920, 800)).toBe(1);
  });

  it("scale: clamps to 0.75 and 2", () => {
    expect(computeUiScale(640, 400)).toBe(0.75);
    expect(computeUiScale(3840, 2400)).toBe(2);
    expect(computeUiScale(0, 0)).toBe(0.75);
  });

  it("uiScale overrides auto scale", () => {
    expect(resolveUiScale(1920, 1200, "auto")).toBe(1.5);
    expect(resolveUiScale(1920, 1200, 1.25)).toBe(1.25);
    expect(resolveUiScale(1920, 1200, 5)).toBe(2);
  });

  it("uiScale setting changes --ui-scale in place", () => {
    const store = createSettingsStore(undefined, createFakeClock());
    installSettingsStore(store);
    const win = {
      innerWidth: 1920,
      innerHeight: 1200,
      document: { documentElement: document.documentElement },
      addEventListener: () => {},
      removeEventListener: () => {},
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
    } as unknown as Window;
    const stop = startUiScale(win);
    const read = () =>
      document.documentElement.style.getPropertyValue("--ui-scale");
    expect(read()).toBe("1.5");
    store.set("display.uiScale", 1.25);
    expect(read()).toBe("1.25");
    store.set("display.uiScale", "auto");
    expect(read()).toBe("1.5");
    stop();
    installSettingsStore(undefined);
  });
});

// @vitest-environment jsdom
/**
 * Sprint 60: con WebGL por software la primera medida no se hace; se aplica el nivel bajo al momento.
 */

import { getSettings, resetSettings, setSetting } from "@dc/ui";
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useQualityProbe } from "../../../src/renderer/world/qualityProbe";

describe("useQualityProbe", () => {
  afterEach(() => {
    cleanup();
    resetSettings();
    vi.unstubAllGlobals();
  });

  it("applies the low tier right away with software WebGL", () => {
    const raf = vi.fn(() => 1);
    vi.stubGlobal("requestAnimationFrame", raf);
    setSetting("display.quality", "auto");
    renderHook(() => useQualityProbe(true, true, true));
    expect(getSettings().display.quality).toBe("low");
    expect(getSettings().display.fpsCap).toBe(60);
    expect(raf).not.toHaveBeenCalled();
  });

  it("measures with a GPU and leaves a chosen tier alone", () => {
    const raf = vi.fn(() => 1);
    vi.stubGlobal("requestAnimationFrame", raf);
    setSetting("display.quality", "auto");
    renderHook(() => useQualityProbe(true, true, false));
    expect(raf).toHaveBeenCalled();
    expect(getSettings().display.quality).toBe("auto");

    cleanup();
    resetSettings();
    setSetting("display.quality", "high");
    renderHook(() => useQualityProbe(true, true, true));
    expect(getSettings().display.quality).toBe("high");
  });
});

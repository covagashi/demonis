// @vitest-environment jsdom
import { createFakeClock } from "@dc/game-core";
import { createSettingsStore, getShortcutHandler } from "@dc/ui";
import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { toggleFullscreen } from "../../src/renderer/shell/fullscreen";
import {
  shortcutContext,
  useSettingsRuntime,
} from "../../src/renderer/shell/settingsRuntime";

afterEach(() => {
  document.body.innerHTML = "";
});

describe("shortcutContext", () => {
  it("is empty without world and windows", () => {
    expect(shortcutContext()).toEqual({ active: [], typing: false });
  });

  it("world is active while the world is visible", () => {
    document.body.innerHTML = '<div data-world-status="ready"></div>';
    expect(shortcutContext().active).toEqual(["world"]);
  });

  it("chatInput needs the focus inside the chat field", () => {
    document.body.innerHTML =
      '<div data-world-status="ready"></div><input id="c" data-shortcut-context="chatInput"><input id="o">';
    expect(shortcutContext().active).toEqual(["world"]);
    (document.getElementById("c") as HTMLInputElement).focus();
    expect(shortcutContext()).toEqual({
      active: ["chatInput", "world"],
      typing: true,
    });
    (document.getElementById("o") as HTMLInputElement).focus();
    expect(shortcutContext()).toEqual({ active: ["world"], typing: true });
  });

  it("codePad, dialog and fm follow their open windows, most specific first", () => {
    document.body.innerHTML =
      '<div data-world-status="ready"></div><div data-shortcut-context="dialog"></div><div data-shortcut-context="codePad"></div><div data-shortcut-context="fm"></div>';
    // Un diálogo modal va por encima de la ventana del taller: su `Enter` gana al de `mergeRune`.
    expect(shortcutContext().active).toEqual([
      "codePad",
      "dialog",
      "fm",
      "world",
    ]);
  });
});

describe("toggleFullscreen", () => {
  it("requests fullscreen and leaves it again", () => {
    const request = vi.fn(async () => {});
    const exit = vi.fn(async () => {});
    let element: Element | null = null;
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => element,
    });
    document.documentElement.requestFullscreen = request;
    document.exitFullscreen = exit;
    toggleFullscreen();
    expect(request).toHaveBeenCalledTimes(1);
    element = document.documentElement;
    toggleFullscreen();
    expect(exit).toHaveBeenCalledTimes(1);
  });
});

describe("useSettingsRuntime", () => {
  it("registers the fullscreen shortcut with the dispatcher", () => {
    const store = createSettingsStore(undefined, createFakeClock());
    const { unmount } = renderHook(() => useSettingsRuntime(store));
    const request = vi.fn(async () => {});
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => null,
    });
    document.documentElement.requestFullscreen = request;
    getShortcutHandler("fullscreen")?.handler(new KeyboardEvent("keydown"));
    expect(request).toHaveBeenCalledTimes(1);
    unmount();
    expect(getShortcutHandler("fullscreen")).toBeUndefined();
  });
});

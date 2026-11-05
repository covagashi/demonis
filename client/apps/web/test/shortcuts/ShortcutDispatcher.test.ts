// @vitest-environment jsdom
import { DEFAULT_SHORTCUTS } from "@dc/game-core";
import { registerShortcutHandler, setShortcutRecording } from "@dc/ui";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  attachShortcutDispatcher,
  type DispatcherContext,
} from "../../src/renderer/shortcuts/ShortcutDispatcher";

let detach: (() => void) | null = null;
const cleanups: Array<() => void> = [];

afterEach(() => {
  detach?.();
  detach = null;
  for (const c of cleanups.splice(0)) c();
  document.body.innerHTML = "";
});

function setup(ctx: DispatcherContext = { active: ["world"], typing: false }) {
  detach = attachShortcutDispatcher({
    getShortcuts: () => DEFAULT_SHORTCUTS,
    getContext: () => ctx,
  });
}

function press(type: "keydown" | "keyup", init: KeyboardEventInit) {
  const e = new KeyboardEvent(type, {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  window.dispatchEvent(e);
  return e;
}

describe("dispatcher", () => {
  it("dispatcher: does not act while a shortcut is being recorded", () => {
    setup();
    const handler = vi.fn();
    cleanups.push(registerShortcutHandler("showTriggers", handler));
    setShortcutRecording(true);
    cleanups.push(() => setShortcutRecording(false));
    const e = press("keydown", { code: "KeyA", key: "a" });
    expect(e.defaultPrevented).toBe(false);
    expect(handler).not.toHaveBeenCalled();
    setShortcutRecording(false);
    press("keydown", { code: "KeyA", key: "a" });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("dispatcher: hold action gets keyup", () => {
    setup();
    const down = vi.fn();
    const up = vi.fn();
    cleanups.push(
      registerShortcutHandler("monsterTooltips", down, { onRelease: up }),
    );
    const e = press("keydown", { code: "KeyZ", key: "z" });
    expect(e.defaultPrevented).toBe(true);
    expect(down).toHaveBeenCalledTimes(1);
    // La repetición automática no vuelve a llamar.
    press("keydown", { code: "KeyZ", key: "z", repeat: true });
    expect(down).toHaveBeenCalledTimes(1);
    expect(up).not.toHaveBeenCalled();
    press("keyup", { code: "KeyZ", key: "z" });
    expect(up).toHaveBeenCalledTimes(1);
    press("keyup", { code: "KeyZ", key: "z" });
    expect(up).toHaveBeenCalledTimes(1);
  });

  it("calls the handler and prevents default for normal actions", () => {
    setup();
    const h = vi.fn();
    cleanups.push(registerShortcutHandler("openInventory", h));
    const e = press("keydown", { code: "KeyI", key: "i" });
    expect(h).toHaveBeenCalledTimes(1);
    expect(e.defaultPrevented).toBe(true);
  });

  it("leaves the key alone without a registered handler", () => {
    setup();
    const e = press("keydown", { code: "KeyI", key: "i" });
    expect(e.defaultPrevented).toBe(false);
  });

  it("does not fire letters while typing in an input", () => {
    setup({ active: ["world"], typing: false });
    const h = vi.fn();
    cleanups.push(registerShortcutHandler("openInventory", h));
    const input = document.createElement("input");
    document.body.append(input);
    input.focus();
    // `typing` se deriva del foco real, no del contexto inyectado.
    input.dispatchEvent(
      new KeyboardEvent("keydown", {
        code: "KeyI",
        key: "i",
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(h).not.toHaveBeenCalled();
  });

  it("ignores handlers whose declared context is not active", () => {
    setup({ active: ["world"], typing: false });
    const h = vi.fn();
    cleanups.push(
      registerShortcutHandler("openInventory", h, { context: "fm" }),
    );
    press("keydown", { code: "KeyI", key: "i" });
    expect(h).not.toHaveBeenCalled();
  });

  it("the last registered handler wins and unregister restores the previous", () => {
    setup();
    const a = vi.fn();
    const b = vi.fn();
    cleanups.push(registerShortcutHandler("openInventory", a));
    const off = registerShortcutHandler("openInventory", b);
    press("keydown", { code: "KeyI", key: "i" });
    expect(b).toHaveBeenCalledTimes(1);
    off();
    press("keydown", { code: "KeyI", key: "i" });
    expect(a).toHaveBeenCalledTimes(1);
  });
});

describe("dispatcher (T6b)", () => {
  it("dispatcher: handler returning false keeps the default action", () => {
    setup();
    cleanups.push(registerShortcutHandler("openInventory", () => false));
    const e = press("keydown", { code: "KeyI", key: "i" });
    expect(e.defaultPrevented).toBe(false);
  });

  it("dispatcher: ignores keys already handled (defaultPrevented)", () => {
    setup();
    const handler = vi.fn();
    cleanups.push(registerShortcutHandler("openInventory", handler));
    const e = new KeyboardEvent("keydown", {
      code: "KeyI",
      key: "i",
      bubbles: true,
      cancelable: true,
    });
    e.preventDefault();
    window.dispatchEvent(e);
    expect(handler).not.toHaveBeenCalled();
  });
});

// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";

import {
  allowsNativeMenu,
  attachContextMenuGuard,
  attachHistoryGuard,
  hasOpenGame,
} from "../../src/renderer/shell/browserGuards";

afterEach(() => {
  document.body.innerHTML = "";
  window.getSelection()?.removeAllRanges();
});

function contextMenuOn(el: Element): boolean {
  const e = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
  el.dispatchEvent(e);
  return e.defaultPrevented;
}

describe("browser guards (sprint 39)", () => {
  it("the right click is the game's, except in fields and selected text", () => {
    document.body.innerHTML =
      '<div id="hud">HUD</div><input id="field"><p id="chat">Hola, Mully</p>';
    const off = attachContextMenuGuard();
    const hud = document.getElementById("hud") as HTMLElement;
    const chat = document.getElementById("chat") as HTMLElement;
    expect(contextMenuOn(hud)).toBe(true);
    expect(contextMenuOn(document.getElementById("field") as HTMLElement)).toBe(
      false,
    );
    expect(contextMenuOn(chat)).toBe(true);
    const range = document.createRange();
    range.selectNodeContents(chat);
    window.getSelection()?.addRange(range);
    expect(allowsNativeMenu(chat.firstChild, window.getSelection())).toBe(true);
    expect(contextMenuOn(chat)).toBe(false);
    // Con texto seleccionado en el chat, el HUD sigue siendo del juego.
    expect(contextMenuOn(hud)).toBe(true);
    off();
    expect(contextMenuOn(hud)).toBe(false);
  });

  it("Alt+arrows and the side mouse buttons do not leave the page", () => {
    document.body.innerHTML = '<input id="field">';
    const off = attachHistoryGuard();
    const key = (target: EventTarget, init: KeyboardEventInit): boolean => {
      const e = new KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        ...init,
      });
      target.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(key(document.body, { code: "ArrowLeft", altKey: true })).toBe(true);
    expect(key(document.body, { code: "ArrowRight", altKey: true })).toBe(true);
    expect(key(document.body, { code: "ArrowLeft" })).toBe(false);
    expect(
      key(document.body, { code: "ArrowLeft", altKey: true, shiftKey: true }),
    ).toBe(false);
    // En un campo, `Alt+←` es saltar palabra (macOS).
    const field = document.getElementById("field") as HTMLElement;
    expect(key(field, { code: "ArrowLeft", altKey: true })).toBe(false);
    const up = (button: number): boolean => {
      const e = new MouseEvent("mouseup", {
        bubbles: true,
        cancelable: true,
        button,
      });
      document.body.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(up(3)).toBe(true);
    expect(up(4)).toBe(true);
    expect(up(0)).toBe(false);
    off();
    expect(up(3)).toBe(false);
  });

  it("a game is open while some session is entering or in the world", () => {
    const phases: Record<string, string> = { h1: "charPick", h2: "login" };
    const registry = {
      ids: () => Object.keys(phases),
      get: (id: string) =>
        ({ getState: () => ({ phase: phases[id] }) }) as never,
    };
    expect(hasOpenGame(registry)).toBe(false);
    phases.h2 = "world";
    expect(hasOpenGame(registry)).toBe(true);
    phases.h2 = "entering";
    expect(hasOpenGame(registry)).toBe(true);
  });
});

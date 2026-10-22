// @vitest-environment jsdom
import {
  DEFAULT_HEROES_CONTROLS,
  DEFAULT_HEROES_PREFERENCES,
  HERO_SESSION_IDS,
  type HeroesSnapshot,
  type SessionId,
} from "@dc/game-core";
import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  audioGate,
  setAudioGateSource,
} from "../../src/renderer/heroes/audioGate";
import {
  focusWorld,
  registerWorldContainer,
} from "../../src/renderer/heroes/focus";
import {
  type HeroShortcutsOptions,
  useHeroShortcuts,
} from "../../src/renderer/heroes/useHeroShortcuts";

const snapshot: HeroesSnapshot = {
  enabled: true,
  autoSwitch: false,
  locked: false,
  activeId: "h1",
  lastConsultedId: null,
  servingId: null,
  limit: 8,
  queue: [],
  notices: [],
  sessions: [1, 2, 3].map((n) => ({
    id: HERO_SESSION_IDS[n - 1] as string,
    profileKey: n === 1 ? "primary-1" : `secondary-${n}`,
    label: `H${n}`,
    primary: n === 1,
    attached: true,
    epoch: 1,
    sequence: 0,
    status: "connected",
    character: null,
    state: "connected",
  })) as unknown as HeroesSnapshot["sessions"],
};

function setup(panelOpen = false) {
  const select = vi.fn<(id: SessionId) => void>();
  const onTogglePanel = vi.fn();
  const focus = vi.fn();
  const options: HeroShortcutsOptions = {
    manager: { snapshot: () => snapshot, select },
    controls: DEFAULT_HEROES_CONTROLS,
    preferences: DEFAULT_HEROES_PREFERENCES,
    panelOpen,
    onTogglePanel,
    focusWorld: focus,
  };
  const hook = renderHook(() => useHeroShortcuts(options));
  return { select, onTogglePanel, focus, hook };
}

function press(target: EventTarget, init: KeyboardEventInit) {
  const ev = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(ev);
  return ev;
}

afterEach(() => {
  document.body.innerHTML = "";
  setAudioGateSource(null);
});

describe("useHeroShortcuts", () => {
  it("Alt+2 selects h2 from chat input", () => {
    const { select, focus, hook } = setup();
    const input = document.createElement("input");
    document.body.append(input);
    input.focus();
    const reachedInput = vi.fn();
    input.addEventListener("keydown", reachedInput);
    const ev = press(input, { code: "Digit2", altKey: true });
    expect(select).toHaveBeenCalledWith("h2");
    expect(focus).toHaveBeenCalledOnce();
    expect(ev.defaultPrevented).toBe(true);
    expect(reachedInput).not.toHaveBeenCalled();
    hook.unmount();
  });

  it("unmatched key reaches game", () => {
    const { select, onTogglePanel, hook } = setup();
    const reached = vi.fn();
    document.body.addEventListener("keydown", reached);
    const ev = press(document.body, { code: "KeyA" });
    expect(reached).toHaveBeenCalledOnce();
    expect(ev.defaultPrevented).toBe(false);
    expect(select).not.toHaveBeenCalled();
    expect(onTogglePanel).not.toHaveBeenCalled();
    document.body.removeEventListener("keydown", reached);
    hook.unmount();
  });

  it("Alt+H toggles panel", () => {
    const closed = setup(false);
    const ev = press(document.body, { code: "KeyH", altKey: true });
    expect(closed.onTogglePanel).toHaveBeenCalledOnce();
    expect(ev.defaultPrevented).toBe(true);
    closed.hook.unmount();

    const open = setup(true);
    press(document.body, { code: "Escape" });
    expect(open.onTogglePanel).toHaveBeenCalledOnce();
    open.hook.unmount();

    const shut = setup(false);
    const esc = press(document.body, { code: "Escape" });
    expect(shut.onTogglePanel).not.toHaveBeenCalled();
    expect(esc.defaultPrevented).toBe(false);
    shut.hook.unmount();
  });

  it("stops listening after unmount and gates audio from the snapshot", () => {
    const { select, hook } = setup();
    hook.unmount();
    press(document.body, { code: "Digit2", altKey: true });
    expect(select).not.toHaveBeenCalled();

    expect(audioGate("h2", "sfx")).toBe(true);
    setAudioGateSource({ snapshot: () => snapshot });
    expect(audioGate("h1", "sfx")).toBe(true);
    expect(audioGate("h2", "sfx")).toBe(false);
    expect(audioGate("h2", "music")).toBe(false);
    expect(audioGate("h1", "music")).toBe(true);
  });
});

describe("focusWorld", () => {
  it("dispatches no mouse events", () => {
    const el = document.createElement("div");
    document.body.append(el);
    const unregister = registerWorldContainer(el);
    expect(el.tabIndex).toBe(-1);
    const mouse = vi.fn();
    for (const t of ["click", "mousedown", "mouseup", "pointerdown"]) {
      document.addEventListener(t, mouse, true);
    }
    const focusSpy = vi.spyOn(el, "focus");
    expect(focusWorld()).toBe(true);
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
    expect(document.activeElement).toBe(el);
    expect(mouse).not.toHaveBeenCalled();
    unregister();
    expect(focusWorld()).toBe(false);
  });
});

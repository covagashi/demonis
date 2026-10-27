import { describe, expect, it } from "vitest";

import {
  type Binding,
  DEFAULT_SHORTCUTS,
  eventToBinding,
  type KeyLike,
  matchBinding,
  resolveAction,
  type ShortcutBindings,
} from "../../src/index";

function key(over: Partial<KeyLike>): KeyLike {
  return {
    code: "KeyI",
    key: "i",
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    metaKey: false,
    ...over,
  };
}

const I: Binding = { key: "I", ctrl: false, shift: false, alt: false };

describe("matchBinding", () => {
  it("matchBinding: requires exact modifiers", () => {
    expect(matchBinding(key({}), I)).toBe(true);
    expect(matchBinding(key({ ctrlKey: true }), I)).toBe(false);
    expect(matchBinding(key({ shiftKey: true }), I)).toBe(false);
    expect(matchBinding(key({ altKey: true }), I)).toBe(false);
    expect(matchBinding(key({ ctrlKey: true }), { ...I, ctrl: true })).toBe(
      true,
    );
    expect(matchBinding(key({}), { ...I, ctrl: true })).toBe(false);
    expect(matchBinding(key({ code: "KeyU", key: "u" }), I)).toBe(false);
  });

  it("matchBinding: Meta never matches and null never matches", () => {
    expect(matchBinding(key({ metaKey: true }), I)).toBe(false);
    expect(matchBinding(key({}), null)).toBe(false);
  });

  it("eventToBinding reads the pressed combination", () => {
    expect(eventToBinding(key({ ctrlKey: true, shiftKey: true }))).toEqual({
      key: "I",
      ctrl: true,
      shift: true,
      alt: false,
    });
    expect(eventToBinding(key({ code: "ControlLeft", key: "Control" }))).toBe(
      null,
    );
    expect(eventToBinding(key({ metaKey: true }))).toBe(null);
  });
});

const world = { active: ["world" as const], typing: false };

describe("resolveAction", () => {
  it("resolves defaults in the world context", () => {
    expect(resolveAction(key({}), world, DEFAULT_SHORTCUTS)).toBe(
      "openInventory",
    );
    expect(
      resolveAction(key({ code: "F1", key: "F1" }), world, DEFAULT_SHORTCUTS),
    ).toBe("passTurn");
    expect(
      resolveAction(key({ code: "Space", key: " " }), world, DEFAULT_SHORTCUTS),
    ).toBe("passTurn");
    expect(
      resolveAction(key({ code: "KeyU", key: "u" }), world, DEFAULT_SHORTCUTS),
    ).toBeNull();
  });

  it("resolveAction: chat context wins over world", () => {
    const shortcuts: ShortcutBindings = {
      ...DEFAULT_SHORTCUTS,
      // Una acción del mundo con la misma tecla que el historial del chat.
      quickSlot1: {
        main: { key: "ArrowUp", ctrl: false, shift: false, alt: false },
        alt: null,
      },
    };
    const up = key({ code: "ArrowUp", key: "ArrowUp" });
    expect(
      resolveAction(
        up,
        { active: ["chatInput", "world"], typing: true },
        shortcuts,
      ),
    ).toBe("chatHistoryUp");
    expect(resolveAction(up, world, shortcuts)).toBe("quickSlot1");
  });

  it("resolveAction: Enter merges a rune in fm and a dialog over fm wins", () => {
    const enter = key({ code: "Enter", key: "Enter" });
    expect(
      resolveAction(
        enter,
        { active: ["fm", "world"], typing: false },
        DEFAULT_SHORTCUTS,
      ),
    ).toBe("mergeRune");
    expect(
      resolveAction(
        enter,
        { active: ["dialog", "fm", "world"], typing: false },
        DEFAULT_SHORTCUTS,
      ),
    ).toBe("acceptDialog");
    expect(
      resolveAction(
        enter,
        { active: ["chatInput", "fm", "world"], typing: true },
        DEFAULT_SHORTCUTS,
      ),
    ).toBe("chatSend");
  });

  it("resolveAction: typing blocks letters but not F1", () => {
    const typing = { active: ["world" as const], typing: true };
    expect(resolveAction(key({}), typing, DEFAULT_SHORTCUTS)).toBeNull();
    expect(
      resolveAction(key({ code: "F1", key: "F1" }), typing, DEFAULT_SHORTCUTS),
    ).toBe("passTurn");
    // Espacio escribe un espacio: no pasa turno aunque la acción permita escribir.
    expect(
      resolveAction(
        key({ code: "Space", key: " " }),
        typing,
        DEFAULT_SHORTCUTS,
      ),
    ).toBeNull();
    expect(
      resolveAction(
        key({ code: "KeyF", key: "f", ctrlKey: true }),
        typing,
        DEFAULT_SHORTCUTS,
      ),
    ).toBe("fullscreen");
  });

  it("uses the alternative binding and falls back to defaults for missing ids", () => {
    expect(
      resolveAction(
        key({ code: "PageUp", key: "PageUp" }),
        { active: ["chatInput", "world"], typing: true },
        {},
      ),
    ).toBe("whisperHistoryUp");
    expect(
      resolveAction(
        key({ code: "Delete", key: "Delete" }),
        { active: ["codePad"], typing: false },
        DEFAULT_SHORTCUTS,
      ),
    ).toBe("codeClear");
  });

  it("ignores actions whose context is not active and unbound actions", () => {
    expect(
      resolveAction(
        key({ code: "ArrowRight", key: "ArrowRight" }),
        world,
        DEFAULT_SHORTCUTS,
      ),
    ).toBeNull();
    const none: ShortcutBindings = {
      ...DEFAULT_SHORTCUTS,
      openInventory: { main: null, alt: null },
    };
    expect(resolveAction(key({}), world, none)).toBeNull();
  });
});

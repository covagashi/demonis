import { describe, expect, it } from "vitest";

import { canonicalKey, formatBinding, type KeyLike } from "../../src/index";

function key(over: Partial<KeyLike>): KeyLike {
  return {
    code: "KeyA",
    key: "a",
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    metaKey: false,
    ...over,
  };
}

describe("canonicalKey", () => {
  it("canonicalKey: KeyQ with key a gives A", () => {
    // AZERTY: la tecla física Q escribe «a»; el atajo sigue la letra que se lee.
    expect(canonicalKey(key({ code: "KeyQ", key: "a" }))).toBe("A");
    expect(canonicalKey(key({ code: "KeyA", key: "A", shiftKey: true }))).toBe(
      "A",
    );
  });

  it("canonicalKey: Digit1 on AZERTY stays Digit1", () => {
    expect(canonicalKey(key({ code: "Digit1", key: "&" }))).toBe("Digit1");
    expect(canonicalKey(key({ code: "Digit1", key: "1" }))).toBe("Digit1");
  });

  it("canonicalKey: other codes pass through and modifiers alone give null", () => {
    expect(canonicalKey(key({ code: "F1", key: "F1" }))).toBe("F1");
    expect(canonicalKey(key({ code: "NumpadAdd", key: "+" }))).toBe(
      "NumpadAdd",
    );
    // Letra no latina (cirílico) o con Alt en macOS: el código tal cual.
    expect(canonicalKey(key({ code: "KeyF", key: "а" }))).toBe("KeyF");
    expect(canonicalKey(key({ code: "ShiftLeft", key: "Shift" }))).toBeNull();
    expect(canonicalKey(key({ code: "", key: "Dead" }))).toBeNull();
  });
});

describe("formatBinding", () => {
  const b = (k: string, mods = "") => ({
    key: k,
    ctrl: mods.includes("c"),
    shift: mods.includes("s"),
    alt: mods.includes("a"),
  });

  it("formats in Spanish", () => {
    expect(formatBinding(b("I", "cs"))).toBe("Ctrl+Mayús+I");
    expect(formatBinding(b("Backspace"))).toBe("Retroceso");
    expect(formatBinding(b("Delete"))).toBe("Supr");
    expect(formatBinding(b("PageUp"))).toBe("Re Pág");
    expect(formatBinding(b("PageDown"))).toBe("Av Pág");
    expect(formatBinding(b("ArrowUp", "s"))).toBe("Mayús+Flecha arriba");
    expect(formatBinding(b("Space"))).toBe("Espacio");
    expect(formatBinding(b("Enter", "c"))).toBe("Ctrl+Intro");
    expect(formatBinding(b("Escape"))).toBe("Esc");
    expect(formatBinding(b("NumpadAdd"))).toBe("Tecla numérica +");
    expect(formatBinding(b("Digit5", "s"))).toBe("Mayús+5");
    expect(formatBinding(b("F1", "a"))).toBe("Alt+F1");
  });

  it("uses the keyboard layout map when it knows the code", () => {
    const map = { get: (c: string) => (c === "Digit1" ? "&" : undefined) };
    expect(formatBinding(b("Digit1"), map)).toBe("&");
    expect(formatBinding(b("Backspace"), map)).toBe("Retroceso");
  });
});

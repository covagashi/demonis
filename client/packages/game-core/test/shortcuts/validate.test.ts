import { describe, expect, it } from "vitest";

import {
  type Binding,
  DEFAULT_HEROES_CONTROLS,
  DEFAULT_SHORTCUTS,
  type ShortcutBindings,
  validateBindings,
} from "../../src/index";

const bd = (key: string, mods = ""): Binding => ({
  key,
  ctrl: mods.includes("c"),
  shift: mods.includes("s"),
  alt: mods.includes("a"),
});

const withBinding = (id: string, main: Binding | null): ShortcutBindings => ({
  ...DEFAULT_SHORTCUTS,
  [id]: { main, alt: null },
});

describe("validateBindings", () => {
  it("accepts the defaults", () => {
    expect(
      validateBindings(DEFAULT_SHORTCUTS, DEFAULT_HEROES_CONTROLS),
    ).toEqual({ conflicts: [], fixed: [] });
  });

  it("browser shortcuts are reserved (sprint 39)", () => {
    const tabs = validateBindings(
      withBinding("openFriends", bd("W", "c")),
      DEFAULT_HEROES_CONTROLS,
    );
    expect(tabs.conflicts).toEqual([
      { a: "openFriends", b: "browser.tabs", binding: bd("W", "c") },
    ]);
    const reload = validateBindings(
      withBinding("passTurn", bd("F5")),
      DEFAULT_HEROES_CONTROLS,
    );
    expect(reload.conflicts.map((c) => c.b)).toEqual(["browser.reload"]);
    // Sin Ctrl, la W es del juego.
    expect(
      validateBindings(
        withBinding("openFriends", bd("W")),
        DEFAULT_HEROES_CONTROLS,
      ).conflicts,
    ).toEqual([]);
  });

  it("validateBindings: detects clash with heroes Alt+2", () => {
    const r = validateBindings(
      withBinding("openFriends", bd("Digit2", "a")),
      DEFAULT_HEROES_CONTROLS,
    );
    expect(r.conflicts).toEqual([
      { a: "openFriends", b: "heroes.slot2", binding: bd("Digit2", "a") },
    ]);
    // Ctrl como portraitModifier no cuenta como atajo.
    const ctrl = validateBindings(
      withBinding("openFriends", bd("Digit2", "c")),
      DEFAULT_HEROES_CONTROLS,
    );
    expect(ctrl.conflicts.filter((c) => c.b.startsWith("heroes"))).toEqual([]);
  });

  it("validateBindings: Alt+H reserved", () => {
    const r = validateBindings(
      withBinding("openGuild", bd("H", "a")),
      DEFAULT_HEROES_CONTROLS,
    );
    expect(r.conflicts).toEqual([
      { a: "openGuild", b: "heroes.panel", binding: bd("H", "a") },
    ]);
  });

  it("validateBindings: fixed action cannot be emptied", () => {
    expect(
      validateBindings(withBinding("escape", null), DEFAULT_HEROES_CONTROLS)
        .fixed,
    ).toEqual(["escape"]);
    expect(
      validateBindings(
        withBinding("chatSend", bd("KeyJ")),
        DEFAULT_HEROES_CONTROLS,
      ).fixed,
    ).toEqual(["chatSend"]);
  });

  it("detects clashes between actions with overlapping contexts only", () => {
    // Misma tecla en dos acciones del mundo: conflicto.
    const same = validateBindings(
      withBinding("openFriends", bd("I")),
      DEFAULT_HEROES_CONTROLS,
    );
    expect(same.conflicts).toEqual([
      { a: "openInventory", b: "openFriends", binding: bd("I") },
    ]);
    // `all` solapa con cualquiera.
    const all = validateBindings(
      withBinding("openFriends", bd("F", "c")),
      DEFAULT_HEROES_CONTROLS,
    );
    expect(all.conflicts).toEqual([
      { a: "fullscreen", b: "openFriends", binding: bd("F", "c") },
    ]);
    // `Space` del código y `Space` de pasar turno no se solapan.
    expect(
      validateBindings(DEFAULT_SHORTCUTS, DEFAULT_HEROES_CONTROLS).conflicts,
    ).toEqual([]);
  });

  it("skips heroes shortcuts that are disabled", () => {
    const controls = { ...DEFAULT_HEROES_CONTROLS, next: "" };
    expect(
      validateBindings(
        withBinding("openFriends", bd("ArrowRight", "a")),
        controls,
      ).conflicts,
    ).toEqual([]);
  });
});

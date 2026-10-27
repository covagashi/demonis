import { DEFAULT_HEROES_CONTROLS } from "@dc/game-core";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  installSettingsStore,
  isShortcutRecording,
  setLanguage,
} from "../../src/index";
import { loadedStore, renderOptions } from "./helpers";

function openTab(props: Parameters<typeof renderOptions>[0] = {}): void {
  renderOptions(props);
  fireEvent.click(screen.getByRole("tab", { name: "Atajos" }));
}

function row(action: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(`[data-action="${action}"]`);
  if (el === null) throw new Error(`falta la fila ${action}`);
  return el;
}

function press(code: string, key: string, init: KeyboardEventInit = {}): void {
  act(() => {
    fireEvent.keyDown(window, { code, key, ...init });
  });
}

function startRecording(action: string, slot: "main" | "alt"): void {
  const button = row(action).querySelector<HTMLButtonElement>(
    `[data-slot="${slot}"]`,
  );
  if (button === null) throw new Error("falta el botón");
  fireEvent.click(button);
}

describe("ShortcutsTab", () => {
  afterEach(() => {
    installSettingsStore(undefined);
    setLanguage("es");
  });

  it("ShortcutsTab records binding and saves", async () => {
    const store = await loadedStore();
    openTab();
    startRecording("openInventory", "main");
    expect(isShortcutRecording()).toBe(true);
    expect(row("openInventory").textContent).toContain("Pulsa una combinación");
    press("KeyX", "x", { ctrlKey: true });
    expect(isShortcutRecording()).toBe(false);
    expect(store.get().shortcuts.openInventory?.main).toEqual({
      key: "X",
      ctrl: true,
      shift: false,
      alt: false,
    });
    expect(row("openInventory").textContent).toContain("Ctrl+X");
    // Alternativo y borrado con Retroceso.
    startRecording("openInventory", "alt");
    press("KeyY", "y");
    expect(store.get().shortcuts.openInventory?.alt?.key).toBe("Y");
    startRecording("openInventory", "alt");
    press("Backspace", "Backspace");
    expect(store.get().shortcuts.openInventory?.alt).toBeNull();
  });

  it("ShortcutsTab Escape cancels the recording", async () => {
    const store = await loadedStore();
    openTab();
    const before = store.get().shortcuts.openInventory;
    startRecording("openInventory", "main");
    press("Escape", "Escape");
    expect(isShortcutRecording()).toBe(false);
    expect(store.get().shortcuts.openInventory).toEqual(before);
    expect(row("openInventory").textContent).not.toContain("Pulsa una");
  });

  it("ShortcutsTab shows clash and replaces", async () => {
    const store = await loadedStore();
    openTab();
    // `C` es el atajo de la ficha del personaje.
    startRecording("openInventory", "main");
    press("KeyC", "c");
    const alert = within(row("openInventory")).getByRole("alert");
    expect(alert.textContent).toContain("Ficha del personaje");
    expect(store.get().shortcuts.openInventory?.main?.key).toBe("I");
    // «Cancelar» deja todo como estaba.
    fireEvent.click(within(alert).getByRole("button", { name: "Cancelar" }));
    expect(within(row("openInventory")).queryByRole("alert")).toBeNull();
    expect(store.get().shortcuts.openCharacteristics?.main?.key).toBe("C");
    // «Reemplazar» quita el atajo a la otra acción.
    startRecording("openInventory", "main");
    press("KeyC", "c");
    fireEvent.click(
      within(within(row("openInventory")).getByRole("alert")).getByRole(
        "button",
        { name: "Reemplazar" },
      ),
    );
    expect(store.get().shortcuts.openInventory?.main?.key).toBe("C");
    expect(store.get().shortcuts.openCharacteristics?.main).toBeNull();
  });

  it("ShortcutsTab clash with a heroes shortcut only offers cancel", async () => {
    const store = await loadedStore();
    openTab();
    startRecording("openSpells", "main");
    press("Digit2", "2", { altKey: true });
    const alert = within(row("openSpells")).getByRole("alert");
    expect(alert.textContent).toContain("Hueco 2");
    expect(
      within(alert).queryByRole("button", { name: "Reemplazar" }),
    ).toBeNull();
    fireEvent.click(within(alert).getByRole("button", { name: "Cancelar" }));
    expect(store.get().shortcuts.openSpells?.main?.key).toBe("S");
  });

  it("ShortcutsTab fixed action locked", async () => {
    await loadedStore();
    openTab();
    const buttons = row("escape").querySelectorAll("button");
    expect(buttons.length).toBe(2);
    for (const b of buttons)
      expect((b as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(buttons[0] as HTMLButtonElement);
    expect(isShortcutRecording()).toBe(false);
    expect(row("escape").querySelector("svg")).not.toBeNull();
  });

  it("ShortcutsTab heroes section read only", async () => {
    await loadedStore();
    const onEditHeroes = vi.fn();
    openTab({
      heroesControls: { ...DEFAULT_HEROES_CONTROLS, next: "Alt+9" },
      onEditHeroes,
    });
    const section = document.querySelector<HTMLElement>(
      '[data-section="heroes"]',
    );
    expect(section).not.toBeNull();
    const heroes = within(section as HTMLElement);
    expect(heroes.getByText("Personaje siguiente")).toBeTruthy();
    expect(heroes.getByText("Alt+9")).toBeTruthy();
    expect(heroes.getByText("Alt+H")).toBeTruthy();
    // Solo hay un botón: el enlace al panel Héroes.
    const buttons = heroes.getAllByRole("button");
    expect(buttons.length).toBe(1);
    fireEvent.click(
      heroes.getByRole("button", { name: "Editar en el panel Héroes" }),
    );
    expect(onEditHeroes).toHaveBeenCalledTimes(1);
  });

  it("ShortcutsTab search filters the list and reset restores defaults", async () => {
    const store = await loadedStore();
    openTab();
    fireEvent.change(
      screen.getByRole("searchbox", { name: "Buscar un atajo" }),
      {
        target: { value: "inventario" },
      },
    );
    expect(
      document.querySelector('[data-action="openInventory"]'),
    ).not.toBeNull();
    expect(document.querySelector('[data-action="openSpells"]')).toBeNull();
    fireEvent.change(
      screen.getByRole("searchbox", { name: "Buscar un atajo" }),
      {
        target: { value: "" },
      },
    );
    startRecording("openInventory", "main");
    press("KeyX", "x");
    expect(store.get().shortcuts.openInventory?.main?.key).toBe("X");
    fireEvent.click(screen.getByRole("button", { name: "Restablecer atajos" }));
    expect(store.get().shortcuts.openInventory?.main?.key).toBe("I");
  });
});

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MenuButtons } from "../../src/hud/MenuButtons";

function hover(element: Element): void {
  fireEvent.pointerEnter(element, { pointerType: "mouse" });
  fireEvent.mouseEnter(element);
  fireEvent.mouseMove(element);
}

describe("MenuButtons", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("MenuButtons: shows nine buttons with their key", async () => {
    render(<MenuButtons onOpenPanel={vi.fn()} />);
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(9);
    const keys = buttons.map((b) => [
      b.getAttribute("aria-label"),
      b.getAttribute("aria-keyshortcuts"),
    ]);
    expect(keys).toEqual([
      ["Ficha", "C"],
      ["Hechizos", "S"],
      ["Inventario", "I"],
      ["Oficios", "J"],
      ["Misiones", "Q"],
      ["Mapa del mundo", "M"],
      ["Amigos", "F"],
      ["Gremio", "G"],
      ["Opciones", "O"],
    ]);

    // El tooltip enseña nombre y tecla cuando el panel está disponible.
    render(
      <MenuButtons availablePanels={["inventory"]} onOpenPanel={vi.fn()} />,
    );
    const inventory = screen.getAllByRole("button", { name: "Inventario" })[1];
    if (inventory === undefined) throw new Error("falta el botón");
    hover(inventory);
    await act(async () => {
      vi.advanceTimersByTime(140);
    });
    expect(screen.getAllByText("Tecla I").length).toBeGreaterThan(0);
  });

  it("MenuButtons: unavailable panel disabled with sprint tooltip", async () => {
    const onOpenPanel = vi.fn();
    render(
      <MenuButtons availablePanels={["character"]} onOpenPanel={onOpenPanel} />,
    );
    const table: [string, string, number][] = [
      ["Hechizos", "S", 21],
      ["Inventario", "I", 21],
      ["Oficios", "J", 21],
      ["Misiones", "Q", 29],
      ["Amigos", "F", 23],
      ["Gremio", "G", 23],
      ["Opciones", "O", 30],
    ];
    for (const [name, key, sprint] of table) {
      const button = screen.getByRole("button", { name });
      expect(button.getAttribute("aria-disabled")).toBe("true");
      fireEvent.click(button);
      hover(button);
      await act(async () => {
        vi.advanceTimersByTime(140);
      });
      expect(
        screen.getAllByText(`Tecla ${key} · Disponible en el sprint ${sprint}`)
          .length,
      ).toBeGreaterThan(0);
      fireEvent.mouseLeave(button);
      fireEvent.pointerLeave(button);
    }
    expect(onOpenPanel).not.toHaveBeenCalled();

    // La Ficha es el único panel que existe: se abre.
    const character = screen.getByRole("button", { name: "Ficha" });
    expect(character.getAttribute("aria-disabled")).toBeNull();
    fireEvent.click(character);
    expect(onOpenPanel).toHaveBeenCalledWith("character");
  });

  it("MenuButtons: world map button opens when available", () => {
    const onOpenPanel = vi.fn();
    render(
      <MenuButtons availablePanels={["worldMap"]} onOpenPanel={onOpenPanel} />,
    );
    const button = screen.getByRole("button", { name: "Mapa del mundo" });
    expect(button.getAttribute("aria-disabled")).toBeNull();
    fireEvent.click(button);
    expect(onOpenPanel).toHaveBeenCalledWith("worldMap");
  });

  it("MenuButtons: heroes button toggles the panel", () => {
    const onToggle = vi.fn();
    const { rerender } = render(
      <MenuButtons
        onOpenPanel={vi.fn()}
        heroes={{ open: false, available: true, onToggle }}
      />,
    );
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(10);
    const heroes = screen.getByRole("button", { name: "Héroes" });
    expect(buttons[0]).toBe(heroes);
    expect(heroes.getAttribute("aria-keyshortcuts")).toBe("Alt+H");
    expect(heroes.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(heroes);
    expect(onToggle).toHaveBeenCalledOnce();

    rerender(
      <MenuButtons
        onOpenPanel={vi.fn()}
        heroes={{ open: true, available: true, onToggle }}
      />,
    );
    expect(heroes.getAttribute("aria-pressed")).toBe("true");

    // Sin modo Héroes (modo réplica): deshabilitado y sin efecto.
    rerender(
      <MenuButtons
        onOpenPanel={vi.fn()}
        heroes={{ open: false, available: false, onToggle }}
      />,
    );
    expect(heroes.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(heroes);
    expect(onToggle).toHaveBeenCalledOnce();
  });
});

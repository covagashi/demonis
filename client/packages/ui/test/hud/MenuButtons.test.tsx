import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MenuButtons } from "../../src/hud/MenuButtons";

describe("MenuButtons", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("MenuButtons: shows nine buttons with their key", () => {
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
  });

  it("MenuButtons: unavailable panel disabled with sprint tooltip", async () => {
    const onOpenPanel = vi.fn();
    render(
      <MenuButtons availablePanels={["character"]} onOpenPanel={onOpenPanel} />,
    );
    const inventory = screen.getByRole("button", { name: "Inventario" });
    expect(inventory.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(inventory);
    expect(onOpenPanel).not.toHaveBeenCalled();

    fireEvent.pointerEnter(inventory, { pointerType: "mouse" });
    fireEvent.mouseEnter(inventory);
    fireEvent.mouseMove(inventory);
    await act(async () => {
      vi.advanceTimersByTime(140);
    });
    expect(screen.getByText("Disponible en el sprint 21")).toBeTruthy();

    // El panel que existe sí se abre.
    const character = screen.getByRole("button", { name: "Ficha" });
    expect(character.getAttribute("aria-disabled")).toBeNull();
    fireEvent.click(character);
    expect(onOpenPanel).toHaveBeenCalledWith("character");
  });
});

import { DEFAULT_HEROES_CONTROLS, type HeroesControls } from "@dc/game-core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ShortcutsTab } from "../../src/heroes";

function setup(controls: HeroesControls = DEFAULT_HEROES_CONTROLS) {
  const onChange = vi.fn();
  render(<ShortcutsTab controls={controls} onChange={onChange} />);
  return { onChange };
}

function binding(action: string) {
  return screen.getByRole("button", { name: new RegExp(`^${action}: `) });
}

describe("ShortcutsTab", { timeout: 20000 }, () => {
  it("ShortcutsTab: records combination and validates", () => {
    const { onChange } = setup();
    fireEvent.click(binding("Personaje siguiente"));
    expect(binding("Personaje siguiente").textContent).toBe(
      "Pulsa la combinación…",
    );
    // Una modificadora sola no termina la grabación.
    fireEvent.keyDown(window, { code: "ControlLeft", ctrlKey: true });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { code: "Digit9", ctrlKey: true });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]?.[0].next).toBe("Ctrl+9");
    expect(screen.queryByRole("alert")).toBeNull();

    // Alt+1 ya es el hueco 1: error bajo la fila y nada se guarda.
    fireEvent.click(binding("Personaje anterior"));
    fireEvent.keyDown(window, { code: "Digit1", altKey: true });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert").textContent).toContain("ya está en uso");

    // Sin modificadores no es un atajo válido.
    fireEvent.click(binding("Personaje anterior"));
    fireEvent.keyDown(window, { code: "KeyA" });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert").textContent).toContain("no es válido");

    // Alt+H está reservado.
    fireEvent.click(binding("Personaje anterior"));
    fireEvent.keyDown(window, { code: "KeyH", altKey: true });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert").textContent).toContain("reservado");

    // Esc cancela sin cambios.
    fireEvent.click(binding("Personaje anterior"));
    fireEvent.keyDown(window, { code: "Escape" });
    expect(binding("Personaje anterior").textContent).toBe("Alt+Left");
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("ShortcutsTab: backspace clears binding", () => {
    const { onChange } = setup();
    fireEvent.click(binding("Hueco 3"));
    fireEvent.keyDown(window, { code: "Backspace" });
    expect(onChange).toHaveBeenCalledTimes(1);
    const next = onChange.mock.calls[0]?.[0] as HeroesControls;
    expect(next.slots[2]).toBe("");
    expect(next.slots[1]).toBe("Alt+2");
    expect(next.next).toBe("Alt+Right");
  });
});

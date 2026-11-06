import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PlusMenu } from "../../src/hud/PlusMenu";

function hover(element: Element): void {
  fireEvent.pointerEnter(element, { pointerType: "mouse" });
  fireEvent.mouseEnter(element);
  fireEvent.mouseMove(element);
}

function openMenu(): void {
  fireEvent.click(screen.getByRole("button", { name: "Más funciones" }));
}

describe("PlusMenu", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("PlusMenu shows claimable badge", () => {
    const { container, rerender } = render(
      <PlusMenu
        claimable={{ count: 3, label: "3" }}
        onOpenWindow={vi.fn()}
        assetsBaseUrl="dca://assets/"
      />,
    );
    // Cerrado: punto rojo sobre el botón «+».
    expect(
      container.querySelector('[data-part="claimable-dot"]'),
    ).not.toBeNull();
    const plusImg = container.querySelector("button img");
    expect(plusImg?.getAttribute("src")).toBe(
      "dca://assets/demonis/commands/buttons/plus.svg",
    );

    openMenu();
    const rows = screen.getAllByRole("menuitem");
    expect(rows.map((r) => r.textContent)).toEqual([
      "Logros3",
      "Enciclopedia",
      "Doble clase",
      "Kolizeum",
      "Tienda",
      "Apoyar",
      "Comandos",
    ]);
    const badge = rows[0]?.querySelector('[data-part="claimable"]');
    expect(badge?.textContent).toBe("3");
    expect(badge?.getAttribute("title")).toBe("3 logros por reclamar");
    expect(rows[0]?.querySelector("img")?.getAttribute("src")).toBe(
      "dca://assets/demonis/commands/buttons/achievement.webp",
    );

    // Sin reclamables no hay insignia ni punto.
    rerender(<PlusMenu claimable={null} onOpenWindow={vi.fn()} />);
    expect(container.querySelector('[data-part="claimable"]')).toBeNull();
    expect(container.querySelector('[data-part="claimable-dot"]')).toBeNull();
  });

  it("PlusMenu hidden in fight", () => {
    const { container, rerender } = render(
      <PlusMenu claimable={null} onOpenWindow={vi.fn()} />,
    );
    openMenu();
    expect(screen.getByRole("menu")).toBeTruthy();
    rerender(<PlusMenu claimable={null} fighting onOpenWindow={vi.fn()} />);
    expect(container.firstChild).toBeNull();
    expect(screen.queryByRole("button", { name: "Más funciones" })).toBeNull();
    // Al salir de la pelea vuelve cerrado.
    rerender(<PlusMenu claimable={null} onOpenWindow={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Más funciones" })).toBeTruthy();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("PlusMenu: opens windows by id and keeps disabled rows inert", async () => {
    const onOpenWindow = vi.fn();
    render(<PlusMenu claimable={null} onOpenWindow={onOpenWindow} />);
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: /Logros/ }));
    expect(onOpenWindow).toHaveBeenLastCalledWith("achievements");
    expect(screen.queryByRole("menu")).toBeNull();

    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Enciclopedia" }));
    expect(onOpenWindow).toHaveBeenLastCalledWith("encyclopedia");

    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Doble clase" }));
    expect(onOpenWindow).toHaveBeenLastCalledWith("dual-class");

    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Tienda" }));
    expect(onOpenWindow).toHaveBeenLastCalledWith("points-shop");

    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Apoyar" }));
    expect(onOpenWindow).toHaveBeenLastCalledWith("support");

    openMenu();
    const commands = screen.getByRole("menuitem", { name: "Comandos" });
    expect(commands.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(commands);
    expect(onOpenWindow).toHaveBeenCalledTimes(5);

    hover(commands);
    await act(async () => {
      vi.advanceTimersByTime(400);
    });
    expect(screen.getAllByText("Pendiente (backlog)").length).toBe(1);

    // Esc cierra la tarjeta.
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

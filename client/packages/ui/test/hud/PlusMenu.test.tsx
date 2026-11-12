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
      <PlusMenu claimable={{ count: 3, label: "3" }} onOpenWindow={vi.fn()} />,
    );
    // Contador rojo sobre el botón «+» (maqueta v16b).
    expect(container.querySelector('[data-part="count"]')?.textContent).toBe(
      "3",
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

    // Sin reclamables no hay insignia ni punto.
    rerender(<PlusMenu claimable={null} onOpenWindow={vi.fn()} />);
    expect(container.querySelector('[data-part="claimable"]')).toBeNull();
    expect(container.querySelector('[data-part="count"]')).toBeNull();
  });

  it("PlusMenu hidden in fight without panel entries", () => {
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

  it("PlusMenu: panel entries come first with their key and survive the fight", () => {
    const onSelect = vi.fn();
    const quick = [
      { id: "friends" as const, keyLabel: "F", onSelect },
      { id: "guild" as const, keyLabel: "G", onSelect },
      { id: "jobs" as const, keyLabel: "J", onSelect },
      { id: "mount" as const, keyLabel: "D", onSelect },
      { id: "heroes" as const, keyLabel: "Alt+H", onSelect },
    ];
    const { rerender } = render(
      <PlusMenu
        claimable={{ count: 2, label: "2" }}
        onOpenWindow={vi.fn()}
        quick={quick}
      />,
    );
    openMenu();
    expect(screen.getAllByRole("menuitem").map((r) => r.textContent)).toEqual([
      "AmigosF",
      "GremioG",
      "OficiosJ",
      "MonturaD",
      "HéroesAlt+H",
      "Logros2",
      "Enciclopedia",
      "Doble clase",
      "Kolizeum",
      "Tienda",
      "Apoyar",
      "Comandos",
    ]);
    fireEvent.click(screen.getByRole("menuitem", { name: /Oficios/ }));
    expect(onSelect).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).toBeNull();

    // En pelea quedan los paneles y se van las ventanas.
    rerender(
      <PlusMenu
        claimable={{ count: 2, label: "2" }}
        fighting
        onOpenWindow={vi.fn()}
        quick={quick}
      />,
    );
    openMenu();
    expect(screen.getAllByRole("menuitem")).toHaveLength(5);
  });
});

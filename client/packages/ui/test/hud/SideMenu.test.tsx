import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SideMenu } from "../../src/hud/SideMenu";

const ALL = [
  "character",
  "spells",
  "inventory",
  "jobs",
  "quests",
  "worldMap",
  "friends",
  "guild",
  "options",
] as const;

function hover(element: Element): void {
  fireEvent.pointerEnter(element, { pointerType: "mouse" });
  fireEvent.mouseEnter(element);
  fireEvent.mouseMove(element);
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("SideMenu", () => {
  it("SideMenu: column buttons in order with their key", () => {
    render(
      <SideMenu
        availablePanels={ALL}
        onOpenPanel={vi.fn()}
        plusMenu={{ claimable: null, onOpenWindow: vi.fn() }}
        chat={{ unread: 0, onOpen: vi.fn() }}
      />,
    );
    const buttons = screen.getAllByRole("button");
    expect(
      buttons.map((b) => [
        b.getAttribute("aria-label"),
        b.getAttribute("aria-keyshortcuts"),
      ]),
    ).toEqual([
      ["Más funciones", null],
      ["Inventario", "I"],
      ["Hechizos", "S"],
      ["Ficha", "C"],
      ["Mapa del mundo", "M"],
      ["Misiones", "Q"],
      ["Chat", "Enter"],
    ]);
    expect(
      screen
        .getByRole("navigation", { name: "Menú del juego" })
        .getAttribute("data-hud"),
    ).toBe("side-menu");
  });

  it("SideMenu: clicking a panel opens it and the tooltip shows the key", async () => {
    const onOpenPanel = vi.fn();
    render(<SideMenu availablePanels={ALL} onOpenPanel={onOpenPanel} />);
    const inventory = screen.getByRole("button", { name: "Inventario" });
    fireEvent.click(inventory);
    expect(onOpenPanel).toHaveBeenCalledWith("inventory");
    hover(inventory);
    await act(async () => {
      vi.advanceTimersByTime(140);
    });
    expect(screen.getAllByText("Tecla I").length).toBeGreaterThan(0);
  });

  it("SideMenu: unavailable panel is disabled with the sprint tooltip", async () => {
    const onOpenPanel = vi.fn();
    render(
      <SideMenu availablePanels={["character"]} onOpenPanel={onOpenPanel} />,
    );
    const map = screen.getByRole("button", { name: "Mapa del mundo" });
    expect(map.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(map);
    hover(map);
    await act(async () => {
      vi.advanceTimersByTime(140);
    });
    expect(
      screen.getAllByText("Tecla M · Disponible en el sprint 24").length,
    ).toBeGreaterThan(0);
    expect(onOpenPanel).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Ficha" }));
    expect(onOpenPanel).toHaveBeenCalledWith("character");
  });

  it("SideMenu: chat button shows the unread counter and opens the chat", () => {
    const onOpen = vi.fn();
    const { container } = render(
      <SideMenu onOpenPanel={vi.fn()} chat={{ unread: 3, onOpen }} />,
    );
    expect(container.querySelector('[data-part="count"]')?.textContent).toBe(
      "3",
    );
    fireEvent.click(screen.getByRole("button", { name: "Chat" }));
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it("SideMenu: plus menu lists friends, guild, jobs, mount and heroes with their keys", () => {
    const onOpenPanel = vi.fn();
    const onToggle = vi.fn();
    render(
      <SideMenu
        availablePanels={ALL}
        onOpenPanel={onOpenPanel}
        heroes={{ open: false, available: true, onToggle }}
        mount={{ open: false, onToggle: vi.fn() }}
        plusMenu={{
          claimable: { count: 2, label: "2" },
          onOpenWindow: vi.fn(),
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Más funciones" }));
    const rows = screen.getAllByRole("menuitem").map((r) => r.textContent);
    expect(rows.slice(0, 5)).toEqual([
      "AmigosF",
      "GremioG",
      "OficiosJ",
      "MonturaD",
      "HéroesAlt+H",
    ]);
    fireEvent.click(screen.getByRole("menuitem", { name: /Oficios/ }));
    expect(onOpenPanel).toHaveBeenCalledWith("jobs");
    fireEvent.click(screen.getByRole("button", { name: "Más funciones" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Héroes/ }));
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it("SideMenu: heroes entry is inert without the heroes mode", () => {
    const onToggle = vi.fn();
    render(
      <SideMenu
        availablePanels={ALL}
        onOpenPanel={vi.fn()}
        heroes={{ open: false, available: false, onToggle }}
        plusMenu={{ claimable: null, onOpenWindow: vi.fn() }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Más funciones" }));
    const heroes = screen.getByRole("menuitem", { name: /Héroes/ });
    expect(heroes.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(heroes);
    expect(onToggle).not.toHaveBeenCalled();
  });
});

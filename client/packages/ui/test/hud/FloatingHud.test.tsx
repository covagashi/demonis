import { SHORTCUT_ACTIONS, touchSubstituteOf } from "@dc/game-core";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { type ReactElement, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { publishDevice } from "../../src/device";
import { demoState } from "../../src/hud/demoData";
import { FloatingHud } from "../../src/hud/FloatingHud";
import { demoFloatingHud } from "../../src/hud/FloatingHud/demo";

afterEach(cleanup);

describe("FloatingHud", () => {
  it("FloatingHud: mounts every piece with its data-hud attribute", () => {
    const { container } = render(
      <FloatingHud
        {...demoFloatingHud(demoState())}
        buffs={{
          entries: [
            {
              guid: 1,
              name: "Bendición",
              iconUrl: null,
              position: 20,
              quantity: 1,
            },
          ],
          onOpen: vi.fn(),
        }}
        frigostSearch={{ visible: true, onSearch: vi.fn() }}
        mapFights={{ visible: true, onOpen: vi.fn() }}
      />,
    );
    const region = screen.getByRole("region", {
      name: "Barra de estado del personaje",
    });
    expect(region.getAttribute("data-state")).toBe("world");
    expect(region.getAttribute("data-session")).toBe("demo");
    for (const hud of [
      "portrait",
      "status",
      "map-title",
      "system",
      "side-menu",
    ]) {
      expect(container.querySelector(`[data-hud="${hud}"]`)).not.toBeNull();
    }
    expect(container.querySelector('[data-hud="buff-bar"]')).not.toBeNull();
    expect(screen.getByTestId("frigost-search")).toBeTruthy();
    expect(screen.getByTestId("map-fights")).toBeTruthy();
    // La barra rápida sigue ahí (la T3 la rediseña).
    expect(screen.getByRole("group", { name: "Tipo de accesos" })).toBeTruthy();
  });

  it("FloatingHud: fight and empty states", () => {
    render(<FloatingHud {...demoFloatingHud(demoState({ fighting: true }))} />);
    expect(screen.getByRole("region").getAttribute("data-state")).toBe("fight");
    cleanup();
    render(
      <FloatingHud {...demoFloatingHud(demoState({ noCharacter: true }))} />,
    );
    expect(screen.getByRole("region").getAttribute("data-state")).toBe("empty");
    expect(screen.queryByText("Aldebrand")).toBeNull();
  });

  it("FloatingHud: portrait click opens the character panel", () => {
    const props = demoFloatingHud(demoState());
    const onOpenPanel = vi.fn();
    render(<FloatingHud {...props} menu={{ ...props.menu, onOpenPanel }} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Ficha del personaje" }),
    );
    expect(onOpenPanel).toHaveBeenCalledWith("character");
  });

  it("FloatingHud: minimap starts folded and opens from the map title", () => {
    const props = demoFloatingHud(demoState());
    function Host(): ReactElement {
      const [open, setOpen] = useState(false);
      return (
        <FloatingHud
          {...props}
          minimap={{ ...props.minimap, open, onToggle: () => setOpen(!open) }}
        />
      );
    }
    const { container } = render(<Host />);
    expect(container.querySelector('[data-hud="minimap"]')).toBeNull();
    const toggle = container.querySelector<HTMLElement>(
      '[data-hud="map-title"] button',
    ) as HTMLElement;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const side = container.querySelector('[data-hud="minimap"]');
    expect(side?.querySelector("[data-session]")).not.toBeNull();
  });

  it("FloatingHud: an open minimap sits under the name and hides in a fight", () => {
    const props = demoFloatingHud(demoState(), { minimapOpen: true });
    const { container } = render(<FloatingHud {...props} />);
    expect(container.querySelector('[data-hud="minimap"]')).not.toBeNull();
    cleanup();
    const fight = demoFloatingHud(demoState({ fighting: true }), {
      minimapOpen: true,
    });
    const { container: inFight } = render(<FloatingHud {...fight} />);
    expect(inFight.querySelector('[data-hud="minimap"]')).toBeNull();
    expect(inFight.querySelector('[data-hud="map-title"]')).not.toBeNull();
  });

  it("FloatingHud: Autopilot, map fights and Fouiller are chips of the status column", () => {
    const onCancel = vi.fn();
    const props = demoFloatingHud(demoState(), {
      autopilot: true,
      mapFights: true,
      frigostSearch: true,
    });
    const { container } = render(
      <FloatingHud
        {...props}
        autopilot={{ active: true, target: { x: 5, y: -18 }, onCancel }}
      />,
    );
    const column = container.querySelector('[data-hud="status"]');
    expect(
      column?.querySelector('[data-testid="autopilot-chip"]'),
    ).not.toBeNull();
    expect(column?.querySelector('[data-testid="map-fights"]')).not.toBeNull();
    expect(
      column?.querySelector('[data-testid="frigost-search"]'),
    ).not.toBeNull();
    expect(screen.getByTestId("map-fights").textContent).toContain("1");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("FloatingHud: system group and side menu actions reach the host", () => {
    const props = demoFloatingHud(demoState());
    const onToggleOptions = vi.fn();
    const onToggleMute = vi.fn();
    const onOpen = vi.fn();
    render(
      <FloatingHud
        {...props}
        system={{ ...props.system, onToggleOptions, onToggleMute }}
        chat={{ unread: 0, onOpen }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Opciones" }));
    fireEvent.click(screen.getByRole("button", { name: "Sonido" }));
    fireEvent.click(screen.getByRole("button", { name: "Chat" }));
    expect(onToggleOptions).toHaveBeenCalledOnce();
    expect(onToggleMute).toHaveBeenCalledOnce();
    expect(onOpen).toHaveBeenCalledOnce();
  });
});

describe("FloatingHud on a phone (sprint 55, T1)", () => {
  afterEach(() => publishDevice({ mode: "desktop", portrait: false }));

  it("FloatingHud phone: top buttons and a single menu with every entry", () => {
    publishDevice({ mode: "phone", portrait: false });
    const props = demoFloatingHud(demoState());
    const onOpenPanel = vi.fn();
    const { container } = render(
      <FloatingHud {...props} menu={{ ...props.menu, onOpenPanel }} />,
    );
    expect(container.querySelector('[data-hud="side-menu"]')).toBeNull();
    expect(container.querySelector('[data-hud="system"]')).toBeNull();
    const top = container.querySelector('[data-hud="phone-top"]');
    expect(top).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Menú" }));
    const menu = screen.getByRole("dialog", { name: "Menú" });
    for (const id of ["inventory", "friends", "options", "sound"]) {
      expect(menu.querySelector(`[data-entry="${id}"]`)).not.toBeNull();
    }
    fireEvent.click(within(menu).getByRole("button", { name: "Hechizos" }));
    expect(onOpenPanel).toHaveBeenCalledWith("spells");
    expect(screen.queryByRole("dialog", { name: "Menú" })).toBeNull();
  });

  it("FloatingHud phone: fight row goes first", () => {
    publishDevice({ mode: "phone", portrait: false });
    const onSelect = vi.fn();
    const { container } = render(
      <FloatingHud
        {...demoFloatingHud(demoState({ fighting: true }))}
        phoneMenu={{
          fight: [
            {
              id: "fight-grid",
              icon: "grid",
              label: "Rejilla",
              keepOpen: true,
              onSelect,
            },
          ],
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Menú" }));
    const groups = container.querySelectorAll("[data-group]");
    expect(groups[0]?.getAttribute("data-group")).toBe("fight");
    fireEvent.click(screen.getByRole("button", { name: "Rejilla" }));
    expect(onSelect).toHaveBeenCalled();
    // Interruptor: el menú sigue abierto.
    expect(screen.getByRole("dialog", { name: "Menú" })).toBeTruthy();
  });
});

describe("FloatingHud phone: touch substitutes (sprint 55, T6)", () => {
  afterEach(() => publishDevice({ mode: "desktop", portrait: false }));

  /** `data-entry` de todas las entradas del menú, fuera y dentro de pelea, con cuenta de MJ. */
  function menuEntries(): Set<string> {
    publishDevice({ mode: "phone", portrait: false });
    const found = new Set<string>();
    for (const fighting of [false, true]) {
      const props = demoFloatingHud(demoState({ fighting }));
      const { container } = render(
        <FloatingHud
          {...props}
          phoneMenu={{
            console: { onToggle: vi.fn() },
            fullscreen: { active: false, onToggle: vi.fn() },
            fight: fighting
              ? ["fight-tactic", "fight-info"].map((id) => ({
                  id,
                  icon: "grid" as const,
                  label: id,
                  onSelect: vi.fn(),
                }))
              : [],
          }}
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: "Menú" }));
      for (const el of container.querySelectorAll("[data-entry]")) {
        found.add(el.getAttribute("data-entry") ?? "");
      }
      cleanup();
    }
    return found;
  }

  it("every shortcut that points at a menu entry has that entry in the phone menu", () => {
    const entries = menuEntries();
    const missing: string[] = [];
    for (const action of SHORTCUT_ACTIONS) {
      const sub = touchSubstituteOf(action.id);
      if (sub?.via === "menu" && !entries.has(sub.entry ?? "")) {
        missing.push(`${action.id} -> ${sub.entry}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("the console entry only shows up for a GM account", () => {
    publishDevice({ mode: "phone", portrait: false });
    const props = demoFloatingHud(demoState());
    const { container } = render(<FloatingHud {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Menú" }));
    expect(container.querySelector('[data-entry="console"]')).toBeNull();
    cleanup();
    const onToggle = vi.fn();
    render(<FloatingHud {...props} phoneMenu={{ console: { onToggle } }} />);
    fireEvent.click(screen.getByRole("button", { name: "Menú" }));
    fireEvent.click(screen.getByRole("button", { name: "Consola" }));
    expect(onToggle).toHaveBeenCalledOnce();
  });
});

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CompanionBadge } from "../../src/hud/CompanionBadge";

const SIGNS = [
  { guid: 10, name: "Inferno", active: true, iconUrl: "dca://inferno.webp" },
  { guid: 11, name: "Styx", active: false, iconUrl: null },
];

function hover(element: Element): void {
  fireEvent.pointerEnter(element, { pointerType: "mouse" });
  fireEvent.mouseEnter(element);
  fireEvent.mouseMove(element);
}

describe("CompanionBadge", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("CompanionBadge hidden without signs", () => {
    const { container } = render(
      <CompanionBadge signs={[]} onToggle={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows active companion and toggles from the menu", () => {
    const onToggle = vi.fn();
    const { container } = render(
      <CompanionBadge signs={SIGNS} onToggle={onToggle} />,
    );
    const root = container.querySelector('[data-part="companion"]');
    expect(root?.hasAttribute("data-active")).toBe(true);
    const button = screen.getByRole("button", {
      name: "Compañero: Inferno, Activo",
    });
    expect(button.querySelector("img")?.getAttribute("src")).toBe(
      "dca://inferno.webp",
    );
    hover(button);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.getAllByText("Inferno").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Activo").length).toBeGreaterThan(0);

    fireEvent.click(button);
    const rows = screen.getAllByRole("menuitem");
    expect(rows.map((r) => r.textContent)).toEqual([
      "InfernoDesactivar",
      "StyxCambiar",
    ]);
    fireEvent.click(rows[1] as HTMLElement);
    expect(onToggle).toHaveBeenCalledWith(11);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("blocked menu does not toggle", () => {
    const onToggle = vi.fn();
    render(
      <CompanionBadge
        signs={[{ ...SIGNS[1], active: false } as (typeof SIGNS)[number]]}
        blockedKey="hud.companion.blockedFight"
        onToggle={onToggle}
      />,
    );
    const button = screen.getByRole("button", { name: "Compañero" });
    fireEvent.click(button);
    const [row] = screen.getAllByRole("menuitem");
    expect(row?.textContent).toBe("StyxActivar");
    expect(row?.getAttribute("aria-disabled")).toBe("true");
    expect(row?.getAttribute("title")).toBe("No se puede cambiar en combate");
    fireEvent.click(row as HTMLElement);
    expect(onToggle).not.toHaveBeenCalled();
  });
});

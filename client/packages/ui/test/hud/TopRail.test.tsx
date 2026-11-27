import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { QuickItemsButton } from "../../src/hud/QuickItemsButton";
import { TopRail } from "../../src/hud/TopRail";

describe("TopRail and QuickItemsButton", () => {
  it("renders SideMenu and SystemButtons inside the top rail", () => {
    render(
      <TopRail
        menu={{
          availablePanels: ["inventory", "spells"],
          onOpenPanel: vi.fn(),
        }}
        system={{
          onToggleOptions: vi.fn(),
          muted: false,
          onToggleMute: vi.fn(),
        }}
      />,
    );

    expect(document.querySelector('[data-hud="top-rail"]')).not.toBeNull();
    expect(document.querySelector('[data-hud="side-menu"]')).not.toBeNull();
    expect(document.querySelector('[data-hud="system"]')).not.toBeNull();
  });

  it("toggles QuickItemsButton open state", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const { rerender } = render(
      <QuickItemsButton
        open={false}
        onToggle={onToggle}
        shortcutLabel="Alt+O"
      />,
    );

    const btn = screen.getByRole("button", { name: "Objetos rápidos" });
    expect(btn.getAttribute("data-state")).toBe("closed");
    await user.click(btn);
    expect(onToggle).toHaveBeenCalledTimes(1);

    rerender(
      <QuickItemsButton
        open={true}
        onToggle={onToggle}
        shortcutLabel="Alt+O"
      />,
    );
    expect(btn.getAttribute("data-state")).toBe("open");
  });
});

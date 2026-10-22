import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ChatFilters } from "../../src/hud/Chat/ChatFilters";

function renderFilters(channels: string, onSetChannel = vi.fn()) {
  const props = {
    localHidden: new Set<never>(),
    onToggleLocal: vi.fn(),
    onSetChannel,
    searchOpen: false,
    onToggleSearch: vi.fn(),
    collapsed: false,
    onToggleCollapsed: vi.fn(),
    onClear: vi.fn(),
  };
  const view = render(<ChatFilters channels={channels} {...props} />);
  return {
    ...view,
    props,
    rerender: (c: string) =>
      view.rerender(<ChatFilters channels={c} {...props} />),
  };
}

describe("ChatFilters", () => {
  it("ChatFilters: unchecking general warns once", async () => {
    const onSetChannel = vi.fn();
    const { rerender } = renderFilters("*#%!pi$:?^", onSetChannel);
    const general = screen.getByRole("button", { name: "General" });
    fireEvent.click(general);
    expect(onSetChannel).not.toHaveBeenCalled();
    expect(await screen.findByText(/no podrás escribir en él/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Desactivar" }));
    expect(onSetChannel).toHaveBeenCalledTimes(1);
    expect(onSetChannel).toHaveBeenCalledWith("*", false);
    rerender("#%!pi$:?^");
    expect(general.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(general);
    expect(onSetChannel).toHaveBeenLastCalledWith("*", true);
    rerender("*#%!pi$:?^");
    fireEvent.click(general);
    expect(onSetChannel).toHaveBeenLastCalledWith("*", false);
    expect(screen.queryByText(/no podrás escribir en él/)).toBeNull();
  });

  it("ChatFilters: private group sends one cC per letter", () => {
    const onSetChannel = vi.fn();
    renderFilters("*#%!pi$:?^", onSetChannel);
    fireEvent.click(
      screen.getByRole("button", { name: "Privado, grupo y equipo" }),
    );
    expect(onSetChannel.mock.calls).toEqual([
      ["p", false],
      ["$", false],
      ["#", false],
    ]);
  });
});

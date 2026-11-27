import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { type ReactElement, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { demoState } from "../../src/hud/demoData";
import { FloatingHud } from "../../src/hud/FloatingHud";
import { demoFloatingHud } from "../../src/hud/FloatingHud/demo";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function Host({
  initialOpen = false,
}: {
  initialOpen?: boolean;
}): ReactElement {
  const [open, setOpen] = useState(initialOpen);
  const props = demoFloatingHud(demoState());
  return (
    <FloatingHud
      {...props}
      quickItems={{
        open,
        onToggle: () => setOpen((v) => !v),
        onClose: () => setOpen(false),
        shortcutLabel: "Alt+O",
      }}
    />
  );
}

describe("QuickItems island (sprint 65, T3)", () => {
  it("opens from the corner button and folds on Escape or after 6s", () => {
    vi.useFakeTimers();
    const { container } = render(<Host />);

    const btn = screen.getByRole("button", { name: "Objetos rápidos" });
    expect(btn.getAttribute("data-state")).toBe("closed");
    expect(container.querySelector('[data-hud="quick-items"]')).toBeNull();

    fireEvent.click(btn);
    expect(btn.getAttribute("data-state")).toBe("open");
    expect(container.querySelector('[data-hud="quick-items"]')).not.toBeNull();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(btn.getAttribute("data-state")).toBe("closed");

    fireEvent.click(btn);
    expect(btn.getAttribute("data-state")).toBe("open");
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(btn.getAttribute("data-state")).toBe("closed");
  });

  it("pauses auto-fold while pointer is over the island", () => {
    vi.useFakeTimers();
    const { container } = render(<Host initialOpen />);
    const island = container.querySelector(
      '[data-hud="quick-items"]',
    ) as HTMLElement;
    expect(island).not.toBeNull();

    fireEvent.pointerEnter(island.parentElement as HTMLElement);
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(container.querySelector('[data-hud="quick-items"]')).not.toBeNull();

    fireEvent.pointerLeave(island.parentElement as HTMLElement);
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(container.querySelector('[data-hud="quick-items"]')).toBeNull();
  });
});

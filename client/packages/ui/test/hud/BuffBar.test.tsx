import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BuffBar } from "../../src/hud/BuffBar";

const ENTRIES = [
  {
    guid: 4,
    name: "Caramelo de Fuego",
    iconUrl: "dca://caramelo.webp",
    position: 20,
    quantity: 1,
  },
  { guid: 6, name: "Tónico", iconUrl: null, position: 74, quantity: 1 },
];

function hover(element: Element): void {
  fireEvent.pointerEnter(element, { pointerType: "mouse" });
  fireEvent.mouseEnter(element);
  fireEvent.mouseMove(element);
}

describe("BuffBar (sprint 53, H76)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("paints nothing without bonus objects", () => {
    const { container } = render(
      <BuffBar sessionId="s" entries={[]} onOpen={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("shows one slot per object, the name on hover and opens the sheet on click", () => {
    const onOpen = vi.fn();
    render(<BuffBar sessionId="s" entries={ENTRIES} onOpen={onOpen} />);
    expect(
      screen.getByRole("group", { name: "Barra de objetos de bonificación" }),
    ).toBeTruthy();
    const candy = screen.getByRole("button", { name: "Caramelo de Fuego" });
    expect(candy.querySelector("img")?.getAttribute("src")).toBe(
      "dca://caramelo.webp",
    );
    hover(candy.parentElement as Element);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.getAllByText("Caramelo de Fuego").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Tónico" }));
    expect(onOpen).toHaveBeenCalledWith(6);
  });
});

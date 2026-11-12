import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MapFightsButton } from "../../src/hud/MapFightsButton";

afterEach(cleanup);

describe("MapFightsButton", () => {
  it("MapFightsButton: a chip with the red counter that opens the fights list", () => {
    const onOpen = vi.fn();
    render(
      <MapFightsButton visible count={2} fighting={false} onOpen={onOpen} />,
    );
    const chip = screen.getByTestId("map-fights");
    expect(chip.textContent).toBe("Peleas del mapa2");
    fireEvent.click(chip);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("hidden without fights or while fighting", () => {
    const { container, rerender } = render(
      <MapFightsButton visible={false} fighting={false} onOpen={vi.fn()} />,
    );
    expect(container.textContent).toBe("");
    rerender(<MapFightsButton visible fighting onOpen={vi.fn()} />);
    expect(container.textContent).toBe("");
  });
});

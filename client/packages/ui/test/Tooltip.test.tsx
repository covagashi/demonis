import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Tooltip } from "../src/components/Tooltip";

describe("Tooltip", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("Tooltip: opens after 120ms on hover", async () => {
    render(
      <Tooltip content="Servidor apagado">
        <button type="button">Pippop</button>
      </Tooltip>,
    );
    const trigger = screen.getByRole("button", { name: "Pippop" });
    fireEvent.pointerEnter(trigger, { pointerType: "mouse" });
    fireEvent.mouseEnter(trigger);
    fireEvent.mouseMove(trigger);
    await act(async () => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.queryByText("Servidor apagado")).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(40);
    });
    expect(screen.getByText("Servidor apagado")).toBeTruthy();
  });
});

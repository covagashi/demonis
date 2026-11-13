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

  // Sprint 56: el globo no se vuelve a pintar por un manejador nuevo, pero llama siempre al último
  // y sí sigue los cambios de contenido.
  it("Tooltip: new inline handlers reach the trigger and content changes still show", async () => {
    const calls: string[] = [];
    const view = (n: number) => (
      <Tooltip content={`Globo ${n}`}>
        <button type="button" onClick={() => calls.push(`clic ${n}`)}>
          <span>Pippop</span>
        </button>
      </Tooltip>
    );
    const { rerender } = render(view(1));
    rerender(view(2));
    const trigger = screen.getByRole("button", { name: "Pippop" });
    fireEvent.click(trigger);
    expect(calls).toEqual(["clic 2"]);
    rerender(view(3));
    fireEvent.pointerEnter(trigger, { pointerType: "mouse" });
    fireEvent.mouseEnter(trigger);
    fireEvent.mouseMove(trigger);
    await act(async () => {
      vi.advanceTimersByTime(140);
    });
    expect(screen.getByText("Globo 3")).toBeTruthy();
  });
});

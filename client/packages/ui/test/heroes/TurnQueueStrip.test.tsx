import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  DEMO_TEAM_SNAPSHOT,
  DEMO_TURN_QUEUE_SNAPSHOT,
  TurnQueueStrip,
} from "../../src/heroes";

describe("TurnQueueStrip", () => {
  it("TurnQueueStrip: highlights serving hero", () => {
    const onSelect = vi.fn();
    render(
      <TurnQueueStrip
        snapshot={DEMO_TURN_QUEUE_SNAPSHOT}
        onSelect={onSelect}
      />,
    );
    const buttons = screen
      .getByRole("region", { name: "Cola de turnos del equipo" })
      .querySelectorAll("button");
    expect([...buttons].map((b) => b.getAttribute("data-session"))).toEqual([
      "h2",
      "h3",
      "h4",
    ]);
    expect([...buttons].map((b) => b.hasAttribute("data-serving"))).toEqual([
      true,
      false,
      false,
    ]);
    expect(screen.getByText("Juega: Loot-Un")).toBeTruthy();
    expect(screen.getByText("Vista bloqueada")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ver a Loot-Deux" }));
    expect(onSelect).toHaveBeenCalledWith("h3");
  });

  it("TurnQueueStrip: hidden outside fight", () => {
    const { container } = render(
      <TurnQueueStrip snapshot={DEMO_TEAM_SNAPSHOT} onSelect={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });
});

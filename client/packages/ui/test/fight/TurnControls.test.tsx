import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { TurnControls, type TurnControlsProps } from "../../src/fight";

function renderControls(extra: Partial<TurnControlsProps> = {}) {
  const onPassTurn = vi.fn();
  const props: TurnControlsProps = {
    sessionId: "h1",
    myTurn: true,
    passing: false,
    turnStartedAt: 0,
    turnDurationMs: 30000,
    now: () => 5000,
    onPassTurn,
    ...extra,
  };
  const view = render(<TurnControls {...props} />);
  return { ...view, onPassTurn };
}

describe("TurnControls", () => {
  it("TurnControls: disabled when not my turn", () => {
    const { onPassTurn } = renderControls({ myTurn: false });
    const pass = screen.getByRole("button", { name: "Pasar turno" });
    expect(pass.getAttribute("aria-disabled")).toBe("true");
    // Sprint 54 (maqueta v16b): en el turno ajeno el botón sale gris con «Esperando».
    expect(pass.textContent).toBe("Esperando");
    fireEvent.click(pass);
    expect(onPassTurn).not.toHaveBeenCalled();
    // El reloj del turno sigue a la vista: 25 s.
    expect(screen.getByRole("timer").getAttribute("data-seconds")).toBe("25");
  });

  it("TurnControls: shows passing while queued", () => {
    const { onPassTurn, rerender } = renderControls();
    const pass = screen.getByRole("button", { name: "Pasar turno" });
    expect(pass.getAttribute("aria-disabled")).toBeNull();
    fireEvent.click(pass);
    expect(onPassTurn).toHaveBeenCalledTimes(1);

    rerender(
      <TurnControls
        sessionId="h1"
        myTurn
        passing
        turnStartedAt={0}
        turnDurationMs={30000}
        now={() => 5000}
        onPassTurn={onPassTurn}
      />,
    );
    const passing = screen.getByRole("button", { name: "Pasando…" });
    expect(passing.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(passing);
    expect(onPassTurn).toHaveBeenCalledTimes(1);
  });

  it("TurnControls: the pill says whose turn it is, with the seconds left", () => {
    const { container, rerender } = renderControls();
    expect(container.textContent).toContain("Tu turno · 25 s");
    rerender(
      <TurnControls
        sessionId="h1"
        myTurn={false}
        passing={false}
        turnStartedAt={0}
        turnDurationMs={30000}
        now={() => 12_000}
        current={{ name: "Larva Azul", side: "rival" }}
        onPassTurn={() => {}}
      />,
    );
    expect(container.textContent).toContain("Larva Azul · 18 s");
    // El anillo del turno ajeno lleva el color del lado de quien juega.
    expect(
      container.querySelector("[data-ring]")?.getAttribute("data-ring"),
    ).toBe("rival");
    expect(
      container
        .querySelector('[data-fight="turn-controls"]')
        ?.getAttribute("data-turn"),
    ).toBe("other");
  });

  it("TurnControls: a spectator sees the clock but cannot pass", () => {
    const { onPassTurn } = renderControls({ myTurn: true, spectator: true });
    const pass = screen.getByRole("button", { name: "Pasar turno" });
    expect(pass.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(pass);
    expect(onPassTurn).not.toHaveBeenCalled();
    expect(screen.getByRole("timer")).toBeTruthy();
  });

  it("TurnControls: no weapon button (the weapon is the first slot of the bar)", () => {
    renderControls();
    expect(screen.queryByRole("button", { name: "Arma" })).toBeNull();
  });
});

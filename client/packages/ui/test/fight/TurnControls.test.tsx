import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { TurnControls, type TurnControlsProps } from "../../src/fight";

function renderControls(extra: Partial<TurnControlsProps> = {}) {
  const onPassTurn = vi.fn();
  const onWeapon = vi.fn();
  const props: TurnControlsProps = {
    sessionId: "h1",
    myTurn: true,
    passing: false,
    turnStartedAt: 0,
    turnDurationMs: 30000,
    now: () => 5000,
    weaponActive: false,
    onPassTurn,
    onWeapon,
    ...extra,
  };
  const view = render(<TurnControls {...props} />);
  return { ...view, onPassTurn, onWeapon };
}

describe("TurnControls", () => {
  it("TurnControls: disabled when not my turn", () => {
    const { onPassTurn, onWeapon } = renderControls({ myTurn: false });
    const pass = screen.getByRole("button", { name: "Pasar turno" });
    expect(pass.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(pass);
    expect(onPassTurn).not.toHaveBeenCalled();
    const weapon = screen.getByRole("button", { name: "Arma" });
    expect(weapon.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(weapon);
    expect(onWeapon).not.toHaveBeenCalled();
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
        weaponActive={false}
        onPassTurn={onPassTurn}
        onWeapon={() => {}}
      />,
    );
    const passing = screen.getByRole("button", { name: "Pasando…" });
    expect(passing.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(passing);
    expect(onPassTurn).toHaveBeenCalledTimes(1);
  });

  it("TurnControls: weapon button toggles weapon mode", () => {
    const { onWeapon } = renderControls({ weaponActive: true });
    const weapon = screen.getByRole("button", { name: "Arma" });
    expect(weapon.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(weapon);
    expect(onWeapon).toHaveBeenCalledTimes(1);
  });
});

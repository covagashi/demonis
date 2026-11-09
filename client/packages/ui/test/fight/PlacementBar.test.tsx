import type { PlacementView } from "@dc/game-core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PlacementBar, type PlacementBarProps } from "../../src/fight";

const VIEW: PlacementView = {
  myTeam: 0,
  cells: [
    [40, 41, 55],
    [300, 301],
  ],
  free: [41, 55],
  ready: new Set(),
  endsAt: 46_000,
  canReady: true,
  challenges: [],
};

function renderBar(extra: Partial<PlacementBarProps> = {}) {
  const onReady = vi.fn();
  const onLeave = vi.fn();
  const props: PlacementBarProps = {
    sessionId: "h1",
    view: VIEW,
    duel: false,
    spectator: false,
    ready: false,
    waiting: false,
    now: () => 1000,
    onReady,
    onLeave,
    ...extra,
  };
  const view = render(<PlacementBar {...props} />);
  return { ...view, props, onReady, onLeave };
}

describe("PlacementBar", () => {
  it("PlacementBar: ready toggles and leave asks confirmation", () => {
    const { onReady, onLeave, rerender, props } = renderBar();
    // Cuenta atrás de 45 s.
    expect(screen.getByRole("timer").getAttribute("data-seconds")).toBe("45");

    fireEvent.click(screen.getByRole("button", { name: "Listo" }));
    expect(onReady).toHaveBeenLastCalledWith(true);

    rerender(<PlacementBar {...props} ready waiting />);
    expect(screen.getByText("Esperando a los demás…")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "No listo" }));
    expect(onReady).toHaveBeenLastCalledWith(false);

    // «Abandonar» abre el diálogo; solo al confirmar se llama a `onLeave`.
    fireEvent.click(screen.getByRole("button", { name: "Abandonar" }));
    expect(onLeave).not.toHaveBeenCalled();
    expect(screen.getByText("¿Abandonar el combate?")).toBeTruthy();
    const dialog = screen.getByRole("dialog");
    fireEvent.click(
      Array.from(dialog.querySelectorAll("button")).find(
        (b) => b.textContent === "Abandonar",
      ) as HTMLButtonElement,
    );
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it("PlacementBar: fight options toggle and party only needs a party", () => {
    const onToggle = vi.fn();
    renderBar({
      options: {
        state: { lock: true, partyOnly: false, help: false, spectators: true },
        inParty: false,
        onToggle,
      },
    });
    const lock = screen.getByRole("button", { name: "Bloquear" });
    expect(lock.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Pedir ayuda" }));
    expect(onToggle).toHaveBeenCalledWith("help");
    const party = screen.getByRole("button", { name: "Solo grupo" });
    fireEvent.click(party);
    expect(onToggle).not.toHaveBeenCalledWith("partyOnly");
  });

  it("PlacementBar: duel hides countdown", () => {
    renderBar({ duel: true });
    expect(screen.queryByRole("timer")).toBeNull();
    expect(screen.getByRole("button", { name: "Listo" })).toBeTruthy();
  });

  it("PlacementBar: spectator only sees the clock", () => {
    const { container } = renderBar({ spectator: true });
    expect(screen.getByRole("timer")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Listo" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Abandonar" })).toBeNull();
    expect(
      container
        .querySelector('[data-fight="placement-bar"]')
        ?.getAttribute("data-state"),
    ).toBe("disabled");
  });
});

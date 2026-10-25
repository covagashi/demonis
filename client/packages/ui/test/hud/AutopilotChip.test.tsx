import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AutopilotChip } from "../../src/hud/AutopilotChip";

afterEach(cleanup);

describe("AutopilotChip", () => {
  it("AutopilotChip hidden while the autopilot is idle", () => {
    const { container } = render(
      <AutopilotChip
        active={false}
        target={{ x: 4, y: -17 }}
        onCancel={vi.fn()}
      />,
    );
    expect(container.textContent).toBe("");
  });

  it("AutopilotChip shows the target and cancels", () => {
    const onCancel = vi.fn();
    render(
      <AutopilotChip active target={{ x: 4, y: -17 }} onCancel={onCancel} />,
    );
    expect(screen.getByRole("status").textContent).toContain(
      "Autopilot hacia 4, -17",
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("AutopilotChip names the edge when there is no target", () => {
    render(<AutopilotChip active target={null} onCancel={vi.fn()} />);
    expect(screen.getByRole("status").textContent).toContain(
      "Autopilot hacia el borde del mapa",
    );
  });
});

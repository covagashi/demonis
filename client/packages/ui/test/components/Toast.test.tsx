import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Toast } from "../../src/components/Toast";

describe("Toast", () => {
  it("uses role status for info/ok and role alert for danger", () => {
    const { rerender } = render(
      <Toast open message="Has subido de nivel" tone="ok" />,
    );
    expect(screen.getByRole("status").textContent).toContain(
      "Has subido de nivel",
    );

    rerender(<Toast open message="Conexión perdida" tone="danger" />);
    expect(screen.getByRole("alert").textContent).toContain("Conexión perdida");
  });

  it("auto-closes after 6 seconds and supports action button", async () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(
      <Toast open message="Guardado" durationMs={6000} onClose={onClose} />,
    );

    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    vi.useRealTimers();

    const user = userEvent.setup();
    const onAction = vi.fn();
    render(
      <Toast
        open
        message="Actualización lista"
        actionLabel="Recargar"
        onAction={onAction}
        durationMs={0}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Recargar" }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

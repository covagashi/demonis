import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Dialog } from "../../src/components/Dialog";
import { useShortcuts } from "../../src/shortcuts/useShortcut";
import { pressShortcut } from "./press";

afterEach(cleanup);

function Group({ onHit }: { onHit: (id: string) => void }) {
  useShortcuts(["quickSlot1", "quickSlot2"], (id) => onHit(id));
  return null;
}

describe("useShortcuts", () => {
  it("registers one handler per action and removes them on unmount", () => {
    const onHit = vi.fn();
    const { unmount } = render(<Group onHit={onHit} />);
    pressShortcut("quickSlot2");
    pressShortcut("quickSlot1");
    expect(onHit.mock.calls).toEqual([["quickSlot2"], ["quickSlot1"]]);
    unmount();
    expect(pressShortcut("quickSlot1")).toBe(false);
  });
});

describe("Dialog acceptDialog", () => {
  const dialog = (open: boolean, onConfirm = vi.fn(), disabled = false) => (
    <Dialog
      open={open}
      onCancel={() => {}}
      onConfirm={onConfirm}
      title="Seguro"
      confirmLabel="Aceptar"
      confirmDisabled={disabled}
    />
  );

  it("acceptDialog key confirms the open dialog", () => {
    const onConfirm = vi.fn();
    render(dialog(true, onConfirm));
    expect(
      document.querySelector('[data-shortcut-context="dialog"]'),
    ).not.toBeNull();
    act(() => void pressShortcut("acceptDialog"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("acceptDialog key leaves Enter to a focused button", () => {
    const onConfirm = vi.fn();
    render(dialog(true, onConfirm));
    const cancel = screen.getByRole("button", { name: "Cancelar" });
    expect(pressShortcut("acceptDialog", {}, cancel)).toBe(false);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("acceptDialog key does not confirm destructive dialogs", () => {
    const onConfirm = vi.fn();
    const danger = (props: { acceptOnEnter?: boolean }) => (
      <Dialog
        open
        tone="danger"
        onCancel={() => {}}
        onConfirm={onConfirm}
        title="Borrar"
        confirmLabel="Borrar"
        {...props}
      />
    );
    const { rerender } = render(danger({}));
    expect(pressShortcut("acceptDialog")).toBe(false);
    expect(onConfirm).not.toHaveBeenCalled();
    // Se puede pedir a mano en uno destructivo, y quitar en uno normal.
    rerender(danger({ acceptOnEnter: true }));
    act(() => void pressShortcut("acceptDialog"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    rerender(
      <Dialog
        open
        acceptOnEnter={false}
        onCancel={() => {}}
        onConfirm={onConfirm}
        title="Seguro"
        confirmLabel="Aceptar"
      />,
    );
    expect(pressShortcut("acceptDialog")).toBe(false);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("acceptDialog key does nothing with the dialog closed or the confirm disabled", () => {
    const onConfirm = vi.fn();
    const { rerender } = render(dialog(false, onConfirm));
    expect(pressShortcut("acceptDialog")).toBe(false);
    rerender(dialog(true, onConfirm, true));
    expect(pressShortcut("acceptDialog")).toBe(false);
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: "Enter" });
  });
});

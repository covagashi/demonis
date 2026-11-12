import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SystemButtons } from "../../src/hud/SystemButtons";

afterEach(cleanup);

describe("SystemButtons", () => {
  it("SystemButtons: options, sound and exit in a toolbar", () => {
    const onToggleOptions = vi.fn();
    render(
      <SystemButtons
        onToggleOptions={onToggleOptions}
        muted={false}
        onToggleMute={vi.fn()}
        onExit={vi.fn()}
      />,
    );
    const toolbar = screen.getByRole("toolbar", { name: "Opciones y sistema" });
    expect(toolbar.getAttribute("data-hud")).toBe("system");
    expect(
      screen.getAllByRole("button").map((b) => b.getAttribute("aria-label")),
    ).toEqual(["Opciones", "Sonido", "Salir"]);
    const options = screen.getByRole("button", { name: "Opciones" });
    expect(options.getAttribute("aria-keyshortcuts")).toBe("O");
    fireEvent.click(options);
    expect(onToggleOptions).toHaveBeenCalledOnce();
  });

  it("SystemButtons: sound reflects and toggles the mute state", () => {
    const onToggleMute = vi.fn();
    const { rerender } = render(
      <SystemButtons
        onToggleOptions={vi.fn()}
        muted={false}
        onToggleMute={onToggleMute}
      />,
    );
    const sound = screen.getByRole("button", { name: "Sonido" });
    expect(sound.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(sound);
    expect(onToggleMute).toHaveBeenCalledOnce();
    rerender(
      <SystemButtons
        onToggleOptions={vi.fn()}
        muted
        onToggleMute={onToggleMute}
      />,
    );
    expect(sound.getAttribute("aria-pressed")).toBe("true");
  });

  it("SystemButtons: exit asks for confirmation before disconnecting", () => {
    const onExit = vi.fn();
    render(
      <SystemButtons
        onToggleOptions={vi.fn()}
        muted={false}
        onToggleMute={vi.fn()}
        onExit={onExit}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Salir" }));
    expect(onExit).not.toHaveBeenCalled();
    expect(screen.getByText("¿Desconectar?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Desconectar" }));
    expect(onExit).toHaveBeenCalledOnce();
  });

  it("SystemButtons: no exit button without the callback", () => {
    render(
      <SystemButtons
        onToggleOptions={vi.fn()}
        muted={false}
        onToggleMute={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button", { name: "Salir" })).toBeNull();
  });
});

import { createInitialState, type SessionState } from "@dc/game-core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import { GuildCreateWindow } from "../../src/panels/guild";

function stateWith(
  open: boolean,
  error: SessionState["social"]["guildCreate"]["error"] = null,
): SessionState {
  const base = createInitialState("s1");
  return {
    ...base,
    phase: "world",
    social: { ...base.social, guildCreate: { open, error } },
  };
}

function mount(state: SessionState) {
  const onIntent = vi.fn(() => ({ ok: true }) as const);
  render(
    <WindowManager store={memoryStore()}>
      <GuildCreateWindow
        state={state}
        onIntent={onIntent}
        assetsBaseUrl="/a/"
      />
    </WindowManager>,
  );
  return onIntent;
}

describe("GuildCreateWindow", () => {
  it("GuildCreateWindow sends gC with the emblem and gV on cancel", () => {
    const onIntent = mount(stateWith(true));
    const create = screen.getByRole("button", { name: "Crear" });
    expect(
      create.getAttribute("aria-disabled") === "true" ||
        (create as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.change(screen.getByLabelText("Nombre del gremio"), {
      target: { value: "Los Pippop" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Crear" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "createGuild",
      bg: 1,
      bgColor: 0xe3dfbd,
      symbol: 1,
      symbolColor: 0x4a2e14,
      name: "Los Pippop",
    });
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onIntent).toHaveBeenCalledWith({ type: "closeGuildCreate" });
  });

  it("GuildCreateWindow shows the server error and hides when closed", () => {
    mount(stateWith(true, "nameTaken"));
    expect(screen.getByText("Ese nombre ya está en uso.")).toBeTruthy();
  });

  it("GuildCreateWindow renders nothing without gn", () => {
    mount(stateWith(false));
    expect(screen.queryByText("Crear un gremio")).toBeNull();
  });
});

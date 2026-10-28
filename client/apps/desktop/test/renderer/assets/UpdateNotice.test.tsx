// @vitest-environment jsdom
import { setLanguage } from "@dc/ui";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  UPDATE_DEMOS,
  type UpdatesSource,
} from "../../../src/renderer/assets/source";
import { UpdateNotice } from "../../../src/renderer/assets/UpdateNotice";
import type { UpdateStatus } from "../../../src/shared/ipc";

beforeEach(() => setLanguage("es"));
afterEach(cleanup);

function fake(name: string, over: Partial<UpdateStatus> = {}) {
  const base = UPDATE_DEMOS[name];
  if (base === undefined) throw new Error(name);
  let current: UpdateStatus = { ...base, ...over };
  let listener: (s: UpdateStatus) => void = () => undefined;
  const source: UpdatesSource & {
    set(next: Partial<UpdateStatus>): void;
  } = {
    status: async () => current,
    onStatus: (cb) => {
      listener = cb;
      return () => undefined;
    },
    restartNow: vi.fn(),
    later: vi.fn(),
    openDownload: vi.fn(),
    set(next) {
      current = { ...current, ...next };
      listener(current);
    },
  };
  return source;
}

async function mount(source: UpdatesSource): Promise<void> {
  await act(async () => {
    render(<UpdateNotice source={source} />);
  });
}

describe("UpdateNotice", () => {
  it("UpdateNotice asks confirmation with connected sessions", async () => {
    const source = fake("autoSessions");
    await mount(source);
    expect(screen.getByText("Actualización 1.3.0 lista")).toBeTruthy();
    expect(screen.getByText("3 sesiones conectadas")).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Reiniciar ahora" }));
    });
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain(
      "Se cerrarán 3 sesiones de Héroes conectadas. ¿Reiniciar?",
    );
    expect(source.restartNow).not.toHaveBeenCalled();
    // Cancelar no reinicia nada.
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(source.restartNow).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Reiniciar ahora" }));
    });
    const confirm = screen
      .getAllByRole("button", { name: "Reiniciar ahora" })
      .at(-1);
    if (confirm === undefined) throw new Error("sin botón de confirmar");
    fireEvent.click(confirm);
    expect(source.restartNow).toHaveBeenCalledTimes(1);
    // El `main` exige la cifra confirmada (sprint 31, revisión final).
    expect(source.restartNow).toHaveBeenCalledWith(3);
  });

  it("UpdateNotice restarts at once without sessions and re-reads the count", async () => {
    const source = fake("auto");
    await mount(source);
    // La cifra cambia entre avisos: se relee al pulsar.
    source.set({});
    fireEvent.click(screen.getByRole("button", { name: "Reiniciar ahora" }));
    await act(async () => undefined);
    expect(source.restartNow).toHaveBeenCalledTimes(1);
    expect(source.restartNow).toHaveBeenCalledWith(0);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("UpdateNotice notify mode offers download", async () => {
    const source = fake("notify");
    await mount(source);
    expect(screen.getByText("Hay una versión nueva: 1.3.0")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Reiniciar ahora" }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Descargar" }));
    expect(source.openDownload).toHaveBeenCalledTimes(1);
    expect(source.restartNow).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Más tarde" }));
    expect(source.later).toHaveBeenCalledTimes(1);
  });

  it("UpdateNotice hides when dismissed, disabled or without a bridge", async () => {
    const dismissed = fake("auto", { dismissed: true });
    await mount(dismissed);
    expect(screen.queryByRole("status")).toBeNull();
    cleanup();
    const disabled = fake("auto", { mode: "disabled", state: "disabled" });
    await mount(disabled);
    expect(screen.queryByRole("status")).toBeNull();
    cleanup();
    await act(async () => {
      render(<UpdateNotice source={null} />);
    });
    expect(screen.queryByRole("status")).toBeNull();
  });
});

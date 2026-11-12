import { act, fireEvent, render, screen } from "@testing-library/react";
import { type ReactElement, useState } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  clampWindowPosition,
  type KeyValueStore,
  Window,
  WindowManager,
} from "../src/components/Window";
import {
  fitWindowPosition,
  HUD_SAFE_BOTTOM,
  HUD_SAFE_RIGHT,
} from "../src/components/Window/geometry";

function fakeStore(
  initial?: unknown,
): KeyValueStore & { set: ReturnType<typeof vi.fn> } {
  return {
    get: vi.fn(async () => initial) as KeyValueStore["get"],
    set: vi.fn(async () => {}),
  };
}

function drag(
  header: HTMLElement,
  from: [number, number],
  to: [number, number],
): void {
  fireEvent.pointerDown(header, {
    button: 0,
    clientX: from[0],
    clientY: from[1],
  });
  fireEvent.pointerMove(document, { clientX: to[0], clientY: to[1] });
  fireEvent.pointerUp(document, { clientX: to[0], clientY: to[1] });
}

function Closable({
  id,
  initial,
}: {
  id: string;
  initial: { x: number; y: number };
}): ReactElement | null {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <Window
      id={id}
      title={id}
      width={300}
      initialPosition={initial}
      onClose={() => setOpen(false)}
    >
      <button type="button">{`acción ${id}`}</button>
    </Window>
  );
}

describe("Window", () => {
  it("Window: opens and drags inside the HUD safe area (sprint 54)", () => {
    // La columna de botones (76 a la derecha) y la barra (86 abajo) quedan libres.
    expect(fitWindowPosition({ x: 1000, y: 600 }, 300, 200)).toEqual({
      x: 1280 - HUD_SAFE_RIGHT - 300,
      y: 800 - HUD_SAFE_BOTTOM - 200,
    });
    expect(fitWindowPosition({ x: -40, y: -10 }, 300, 200)).toEqual({
      x: 0,
      y: 0,
    });
    // Más grande que la zona: arriba a la izquierda.
    expect(fitWindowPosition({ x: 300, y: 300 }, 1250, 780)).toEqual({
      x: 0,
      y: 0,
    });
    // Alto desconocido: solo la cabecera cuenta.
    expect(fitWindowPosition({ x: 10, y: 790 }, 300)).toEqual({
      x: 10,
      y: 800 - HUD_SAFE_BOTTOM,
    });
  });

  it("Window: drag keeps header inside canvas", () => {
    expect(clampWindowPosition({ x: -1000, y: -50 }, 300)).toEqual({
      x: -260,
      y: 0,
    });
    expect(clampWindowPosition({ x: 5000, y: 5000 }, 300)).toEqual({
      x: 1240,
      y: 762,
    });
    render(
      <WindowManager store={fakeStore()}>
        <Window
          id="inv"
          title="Inventario"
          width={300}
          initialPosition={{ x: 100, y: 100 }}
          onClose={() => {}}
        >
          contenido
        </Window>
      </WindowManager>,
    );
    const dialog = screen.getByRole("dialog", { name: "Inventario" });
    const header = dialog.querySelector("header") as HTMLElement;
    drag(header, [150, 110], [150 - 2000, 110 - 2000]);
    expect(dialog.style.left).toBe("calc(-260 * var(--u))");
    expect(dialog.style.top).toBe("calc(0 * var(--u))");
    // Sprint 54: no entra en la columna de la derecha (76) ni en la barra de abajo (86).
    drag(header, [0, 0], [5000, 5000]);
    expect(dialog.style.left).toBe("calc(904 * var(--u))");
    expect(dialog.style.top).toBe("calc(676 * var(--u))");
  });

  it("Window: persists position under ui.layout", async () => {
    const store = fakeStore({ ficha: { x: 20, y: 30 } });
    render(
      <WindowManager store={store}>
        <Window id="ficha" title="Ficha" width={300} onClose={() => {}}>
          contenido
        </Window>
        <Window
          id="inv"
          title="Inventario"
          width={300}
          initialPosition={{ x: 100, y: 100 }}
          onClose={() => {}}
        >
          contenido
        </Window>
      </WindowManager>,
    );
    await act(async () => {});
    // La posición guardada se aplica al llegar del almacén.
    expect(screen.getByRole("dialog", { name: "Ficha" }).style.left).toBe(
      "calc(20 * var(--u))",
    );
    const header = screen
      .getByRole("dialog", { name: "Inventario" })
      .querySelector("header") as HTMLElement;
    drag(header, [10, 10], [60, 30]);
    expect(store.set).toHaveBeenLastCalledWith("ui.layout", {
      ficha: { x: 20, y: 30 },
      inv: { x: 150, y: 120 },
    });
  });

  it("Window: focuses the first control on open", () => {
    render(
      <WindowManager store={fakeStore()}>
        <Closable id="a" initial={{ x: 0, y: 0 }} />
      </WindowManager>,
    );
    expect(document.activeElement?.textContent).toBe("acción a");
  });
});

describe("WindowManager", () => {
  it("WindowManager: click brings window to top", () => {
    render(
      <WindowManager store={fakeStore()}>
        <Closable id="a" initial={{ x: 0, y: 0 }} />
        <Closable id="b" initial={{ x: 50, y: 50 }} />
      </WindowManager>,
    );
    const a = screen.getByRole("dialog", { name: "a" });
    const b = screen.getByRole("dialog", { name: "b" });
    expect(b.dataset.top).toBe("true");
    expect(a.dataset.top).toBeUndefined();
    fireEvent.pointerDown(screen.getByText("acción a"));
    expect(a.dataset.top).toBe("true");
    expect(b.dataset.top).toBeUndefined();
    expect(a.style.zIndex).toBe("calc(var(--z-window) + 1)");
    expect(b.style.zIndex).toBe("calc(var(--z-window) + 0)");
  });

  it("WindowManager: Escape closes top window only", () => {
    render(
      <WindowManager store={fakeStore()}>
        <Closable id="a" initial={{ x: 0, y: 0 }} />
        <Closable id="b" initial={{ x: 50, y: 50 }} />
      </WindowManager>,
    );
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "b" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "a" })).toBeTruthy();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "a" })).toBeNull();
  });
});

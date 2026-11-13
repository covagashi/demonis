import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ItemSlot } from "../src/components/ItemSlot";
import { getPick, setPick } from "../src/components/ItemSlot/pick";
import {
  type KeyValueStore,
  Window,
  WindowManager,
} from "../src/components/Window";
import { publishDevice } from "../src/device";

const store: KeyValueStore = {
  get: vi.fn(async () => undefined) as KeyValueStore["get"],
  set: vi.fn(async () => {}),
};

afterEach(() => {
  act(() => {
    setPick(null);
    publishDevice({ mode: "desktop", portrait: false });
  });
});

describe("Window en el móvil (sprint 55, T4)", () => {
  it("sale como hoja a pantalla completa, sin posición ni arrastre y con el cerrar grande", () => {
    publishDevice({ mode: "phone", portrait: false });
    const onClose = vi.fn();
    render(
      <WindowManager store={store}>
        <Window
          id="inv"
          title="Inventario"
          width={300}
          height={200}
          shortcut="I"
          initialPosition={{ x: 100, y: 100 }}
          onClose={onClose}
        >
          contenido
        </Window>
      </WindowManager>,
    );
    const dialog = screen.getByRole("dialog", { name: "Inventario" });
    expect(dialog.dataset.sheet).toBe("true");
    expect(dialog.style.left).toBe("");
    expect(dialog.style.width).toBe("");
    expect(screen.queryByText("I")).toBeNull();
    const header = dialog.querySelector("header") as HTMLElement;
    fireEvent.pointerDown(header, { button: 0, clientX: 150, clientY: 110 });
    fireEvent.pointerMove(document, { clientX: 400, clientY: 400 });
    fireEvent.pointerUp(document, { clientX: 400, clientY: 400 });
    expect(dialog.style.left).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("en el PC sigue siendo una ventana con posición", () => {
    render(
      <WindowManager store={store}>
        <Window id="inv" title="Inventario" width={300} onClose={() => {}}>
          contenido
        </Window>
      </WindowManager>,
    );
    const dialog = screen.getByRole("dialog", { name: "Inventario" });
    expect(dialog.dataset.sheet).toBeUndefined();
    expect(dialog.style.left).not.toBe("");
  });

  it("al cerrarla se suelta el objeto elegido", () => {
    publishDevice({ mode: "phone", portrait: false });
    const { unmount } = render(
      <WindowManager store={store}>
        <Window id="inv" title="Inventario" width={300} onClose={() => {}}>
          <ItemSlot
            item={{ icon: "", name: "Amuleto" }}
            dragData="1f"
            pickable
          />
        </Window>
      </WindowManager>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Amuleto" }));
    expect(getPick()?.data).toBe("1f");
    unmount();
    expect(getPick()).toBeNull();
  });

  it("elegir un objeto y tocar un destino llama a onDrop; con ratón no elige", () => {
    const onDrop = vi.fn();
    publishDevice({ mode: "phone", portrait: false });
    render(
      <>
        <ItemSlot item={{ icon: "", name: "Amuleto" }} dragData="1f" pickable />
        <ItemSlot ariaLabel="Hueco" onDrop={onDrop} />
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Amuleto" }));
    expect(screen.getByRole("button", { name: "Hueco" }).dataset.target).toBe(
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Hueco" }));
    expect(onDrop).toHaveBeenCalledWith("1f", expect.anything());
    expect(getPick()).toBeNull();

    act(() => publishDevice({ mode: "desktop", portrait: false }));
    fireEvent.click(screen.getByRole("button", { name: "Amuleto" }));
    expect(getPick()).toBeNull();
  });
});

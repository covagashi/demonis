// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  clampMenuPosition,
  type PopupEntry,
  WorldPopupMenu,
} from "../src/renderer/world/WorldPopupMenu";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const bounds = { width: 400, height: 300 };

const entries: PopupEntry[] = [
  { id: 114, label: "Utilizar", enabled: true },
  {
    id: 44,
    label: "Guardar la posición",
    enabled: false,
    reason: "Sin permiso",
  },
  { id: 7, label: "Beber", enabled: true },
];

function mount(extra: Partial<Parameters<typeof WorldPopupMenu>[0]> = {}) {
  const onSelect = vi.fn();
  const onClose = vi.fn();
  render(
    <WorldPopupMenu
      x={20}
      y={30}
      title="Zaap"
      entries={entries}
      bounds={bounds}
      onSelect={onSelect}
      onClose={onClose}
      {...extra}
    />,
  );
  return { onSelect, onClose };
}

describe("WorldPopupMenu", () => {
  it("WorldPopupMenu: disabled entry shows reason and does not fire", () => {
    const { onSelect } = mount();
    const disabled = screen.getByRole("menuitem", {
      name: "Guardar la posición",
    });
    expect(disabled.getAttribute("aria-disabled")).toBe("true");
    expect(disabled.getAttribute("title")).toBe("Sin permiso");
    fireEvent.click(disabled);
    expect(onSelect).not.toHaveBeenCalled();
    // Una habilitada sí dispara, con su id, y no lleva `title`.
    const enabled = screen.getByRole("menuitem", { name: "Utilizar" });
    expect(enabled.getAttribute("title")).toBeNull();
    fireEvent.click(enabled);
    expect(onSelect).toHaveBeenCalledWith(114);
  });

  it("WorldPopupMenu: keyboard selection", () => {
    const { onSelect, onClose } = mount();
    const active = () =>
      screen
        .getAllByRole("menuitem")
        .findIndex((el) => el.getAttribute("data-active") === "true");
    // Intro sin nada resaltado no elige.
    fireEvent.keyDown(window, { key: "Enter" });
    expect(onSelect).not.toHaveBeenCalled();
    // Abajo salta la deshabilitada: Utilizar (0) -> Beber (2) -> vuelta a Utilizar.
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(active()).toBe(0);
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(active()).toBe(2);
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(active()).toBe(0);
    // Arriba recorre al revés.
    fireEvent.keyDown(window, { key: "ArrowUp" });
    expect(active()).toBe(2);
    fireEvent.keyDown(window, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith(7);
    // Esc cierra.
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("WorldPopupMenu: closes on a click outside but not inside", () => {
    const { onClose } = mount();
    fireEvent.pointerDown(screen.getByRole("menu"));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.pointerDown(document.body);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("WorldPopupMenu: clamps inside game area", () => {
    // Pura: cabe, se sale por la derecha, por abajo, por ambos y no cabe.
    const size = { width: 200, height: 100 };
    expect(clampMenuPosition(20, 30, size, bounds)).toEqual({ x: 20, y: 30 });
    expect(clampMenuPosition(390, 30, size, bounds)).toEqual({ x: 200, y: 30 });
    expect(clampMenuPosition(20, 290, size, bounds)).toEqual({ x: 20, y: 200 });
    expect(clampMenuPosition(399, 299, size, bounds)).toEqual({
      x: 200,
      y: 200,
    });
    expect(
      clampMenuPosition(50, 50, { width: 500, height: 400 }, bounds),
    ).toEqual({ x: 0, y: 0 });

    // En el componente, con la caja medida: clic en la esquina inferior derecha.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      width: 200,
      height: 100,
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: 200,
      bottom: 100,
      toJSON: () => ({}),
    });
    mount({ x: 395, y: 295 });
    const menu = screen.getAllByRole("menu").at(-1) as HTMLElement;
    expect(menu.style.left).toBe("200px");
    expect(menu.style.top).toBe("200px");
  });
});

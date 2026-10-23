import type { ZaapRow, ZaapView } from "@dc/game-core";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import { ZaapWindow } from "../../src/panels/zaap";

function row(
  over: Partial<ZaapRow> & Pick<ZaapRow, "mapId" | "name">,
): ZaapRow {
  return {
    coords: "[0, 0]",
    cost: 30,
    affordable: true,
    current: false,
    isSave: false,
    ...over,
  };
}

const VIEW: ZaapView = {
  kind: "zaap",
  kamas: 50,
  pending: null,
  error: null,
  rows: [
    row({
      mapId: 7411,
      name: "Astrub (Ciudad de Astrub)",
      coords: "[4, -19]",
      current: true,
      cost: 0,
    }),
    row({
      mapId: 4263,
      name: "Amakna (Castillo de Amakna)",
      coords: "[3, -5]",
      cost: 40,
    }),
    row({
      mapId: 7438,
      name: "Amakna (Pueblo de Amakna)",
      coords: "[1, -2]",
      cost: 30,
      isSave: true,
    }),
    row({
      mapId: 8000,
      name: "Brakmar (Ciudad)",
      coords: "[-26, 37]",
      cost: 900,
      affordable: false,
    }),
  ],
};

function mount(view: ZaapView, onTravel = vi.fn(), onClose = vi.fn()) {
  render(
    <WindowManager store={memoryStore()}>
      <ZaapWindow view={view} onTravel={onTravel} onClose={onClose} />
    </WindowManager>,
  );
  return { onTravel, onClose };
}

// jsdom no maqueta: el virtualizador de la lista lee offsetWidth/offsetHeight.
const sizes = { offsetHeight: 400, offsetWidth: 400 } as const;
const saved = new Map<string, PropertyDescriptor | undefined>();

describe("ZaapWindow", () => {
  beforeAll(() => {
    for (const [prop, value] of Object.entries(sizes)) {
      saved.set(
        prop,
        Object.getOwnPropertyDescriptor(HTMLElement.prototype, prop),
      );
      Object.defineProperty(HTMLElement.prototype, prop, {
        configurable: true,
        get: () => value,
      });
    }
  });
  afterAll(() => {
    for (const [prop, descriptor] of saved) {
      if (descriptor !== undefined)
        Object.defineProperty(HTMLElement.prototype, prop, descriptor);
    }
  });

  it("ZaapWindow disables unaffordable destination", () => {
    const { onTravel } = mount(VIEW);
    expect(screen.getByRole("dialog", { name: "Zaap" })).toBeTruthy();
    const travel = screen.getByRole("button", { name: "Viajar" });
    expect(travel.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(screen.getByRole("option", { name: /Brakmar/u }));
    expect(travel.getAttribute("aria-disabled")).toBe("true");
    expect(travel.getAttribute("title")).toBe("No tienes kamas suficientes");
    fireEvent.doubleClick(screen.getByRole("option", { name: /Brakmar/u }));
    expect(onTravel).not.toHaveBeenCalled();
    expect(screen.getByText("Aquí")).toBeTruthy();
    fireEvent.doubleClick(screen.getByRole("option", { name: /Astrub/u }));
    expect(onTravel).not.toHaveBeenCalled();
  });

  it("ZaapWindow travels on double click", () => {
    const { onTravel } = mount(VIEW);
    fireEvent.doubleClick(
      screen.getByRole("option", { name: /Pueblo de Amakna/u }),
    );
    expect(onTravel).toHaveBeenCalledWith(7438);
    expect(onTravel).toHaveBeenCalledTimes(1);
  });

  it("ZaapWindow travels with the button and searches without accents", () => {
    const { onTravel } = mount(VIEW);
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "CASTILLO" },
    });
    expect(screen.getAllByRole("option")).toHaveLength(1);
    fireEvent.click(screen.getByRole("option", { name: /Castillo/u }));
    fireEvent.click(screen.getByRole("button", { name: "Viajar" }));
    expect(onTravel).toHaveBeenCalledWith(4263);
  });

  it("ZaapWindow ignores a selected destination hidden by the search", () => {
    const { onTravel } = mount(VIEW);
    fireEvent.click(screen.getByRole("option", { name: /Castillo/u }));
    const travel = screen.getByRole("button", { name: "Viajar" });
    expect(travel.getAttribute("aria-disabled")).not.toBe("true");
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "pueblo" },
    });
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(travel.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(travel);
    expect(onTravel).not.toHaveBeenCalled();
  });

  it("ZaapWindow blocks the list while travelling and shows errors", () => {
    const { onTravel } = mount({
      ...VIEW,
      kind: "zaapi",
      pending: 4263,
      error: "Destino no disponible",
    });
    expect(screen.getByRole("dialog", { name: "Zaapi" })).toBeTruthy();
    expect(screen.getByText("Viajando…")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe("Destino no disponible");
    fireEvent.doubleClick(screen.getByRole("option", { name: /Castillo/u }));
    expect(onTravel).not.toHaveBeenCalled();
  });

  it("ZaapWindow shows the empty state and closes", () => {
    const { onClose } = mount({ ...VIEW, rows: [VIEW.rows[0] as ZaapRow] });
    expect(
      screen.getByText("No conoces ningún otro zaap en esta zona"),
    ).toBeTruthy();
    fireEvent.click(
      screen.getAllByRole("button", { name: "Cerrar" }).at(-1) as HTMLElement,
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

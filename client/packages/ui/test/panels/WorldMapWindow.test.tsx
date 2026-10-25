import { selectWorldMap, type WorldMapView } from "@dc/game-core";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import {
  type AutopilotResult,
  WorldMapWindow,
} from "../../src/panels/worldMap";

/** Dos zonas contiguas (Amakna x 0..9, Astrub x 10..19) en la fila y = -19. */
const LANG = {
  maps: {
    MA: {
      a: { "0": { n: "Amakna", sua: 0 }, "1": { n: "Astrub", sua: 0 } },
      sa: {
        "10": { n: "Pradera", a: 0 },
        "11": { n: "Ciudad de Astrub", a: 1 },
      },
      m: Object.fromEntries(
        Array.from({ length: 20 }, (_, x) => [
          String(100 + x),
          { x, y: -19, sa: x < 10 ? 10 : 11 },
        ]),
      ),
    },
  },
};

const VIEW: WorldMapView = {
  model: selectWorldMap(LANG),
  me: { mapId: 114, x: 14, y: -19, name: "Astrub (Ciudad de Astrub)" },
  quests: [],
};

function mount(
  onMark = vi.fn(),
  onAutopilotTo?: (x: number, y: number) => AutopilotResult,
): HTMLElement {
  render(
    <WindowManager store={memoryStore()}>
      <WorldMapWindow
        view={VIEW}
        onMark={onMark}
        {...(onAutopilotTo === undefined ? {} : { onAutopilotTo })}
        onClose={vi.fn()}
      />
    </WindowManager>,
  );
  return screen.getByTestId("worldmap-canvas");
}

/**
 * Coordenadas de cliente (jsdom no maqueta: el lienzo mide 776 × 474 en el origen) del centro de
 * la casilla `(x, y)` con la cámara actual.
 */
function pointOf(canvas: HTMLElement, x: number, y: number) {
  const [cx, cy] = (canvas.dataset.center ?? "0,0").split(",").map(Number);
  const z = 14 * Number(canvas.dataset.zoom);
  return {
    clientX: 776 / 2 + (x - (cx ?? 0)) * z,
    clientY: 474 / 2 + (y - (cy ?? 0)) * z,
  };
}

describe("WorldMapWindow", () => {
  // jsdom no tiene canvas 2D: el dibujo se omite y las pruebas miran el modelo y los textos.
  beforeAll(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });
  afterAll(() => {
    vi.restoreAllMocks();
  });

  it("WorldMapWindow centers on player", () => {
    const canvas = mount();
    expect(canvas.dataset.center).toBe("14,-19");
    const here = screen.getByTestId("worldmap-here").textContent ?? "";
    expect(here).toContain("Astrub (Ciudad de Astrub)");
    expect(here).toContain("14, -19");

    // Tras ir a otra casilla, «Centrar en mí» vuelve.
    const [x, y] = screen.getAllByRole("textbox");
    if (x === undefined || y === undefined) throw new Error("faltan campos");
    fireEvent.change(x, { target: { value: "3" } });
    fireEvent.change(y, { target: { value: "-19" } });
    fireEvent.click(screen.getByRole("button", { name: "Ver" }));
    expect(canvas.dataset.center).toBe("3,-19");
    fireEvent.click(screen.getByRole("button", { name: "Centrar en mí" }));
    expect(canvas.dataset.center).toBe("14,-19");
  });

  it("WorldMapWindow shows hovered cell info", () => {
    const onMark = vi.fn();
    const canvas = mount(onMark);
    const hover = (): string =>
      screen.getByTestId("worldmap-hover").textContent ?? "";
    expect(hover()).toContain("Pasa el ratón por el mapa");
    fireEvent.pointerMove(canvas, pointOf(canvas, 4, -19));
    expect(hover()).toContain("Pradera");
    expect(hover()).toContain("Amakna");
    expect(hover()).toContain("4, -19");
    fireEvent.pointerMove(canvas, pointOf(canvas, 12, -19));
    expect(hover()).toContain("Ciudad de Astrub");
    // Fuera del continente es mar.
    fireEvent.pointerMove(canvas, pointOf(canvas, 12, -30));
    expect(hover()).toContain("Mar o zona sin explorar");
    fireEvent.pointerLeave(canvas);
    expect(hover()).toContain("Pasa el ratón por el mapa");
    // El doble clic marca la casilla.
    fireEvent.doubleClick(canvas, pointOf(canvas, 5, -19));
    expect(onMark).toHaveBeenCalledWith(5, -19);
  });

  it("WorldMapWindow zooms within limits", () => {
    const canvas = mount();
    const zoom = screen.getByRole("status", { name: "Zoom" });
    expect(zoom.textContent).toBe("75 %");
    for (let i = 0; i < 12; i++) fireEvent.wheel(canvas, { deltaY: -100 });
    expect(zoom.textContent).toBe("250 %");
    expect(
      screen
        .getByRole("button", { name: "Acercar" })
        .getAttribute("aria-disabled"),
    ).toBe("true");
    for (let i = 0; i < 12; i++) fireEvent.wheel(canvas, { deltaY: 100 });
    expect(zoom.textContent).toBe("50 %");
    fireEvent.click(screen.getByRole("button", { name: "Acercar" }));
    expect(zoom.textContent).toBe("75 %");
  });

  it("WorldMapWindow Ir a calls the autopilot and shows refusals", () => {
    const onAutopilotTo = vi.fn<(x: number, y: number) => AutopilotResult>(
      () => ({ ok: true }),
    );
    mount(vi.fn(), onAutopilotTo);
    const x = screen.getByRole("textbox", { name: "Autopilot, coordenada x" });
    const y = screen.getByRole("textbox", { name: "Autopilot, coordenada y" });
    fireEvent.change(x, { target: { value: "3" } });
    fireEvent.change(y, { target: { value: "-19" } });
    fireEvent.click(screen.getByRole("button", { name: "Ir" }));
    expect(onAutopilotTo).toHaveBeenCalledWith(3, -19);
    // Coordenadas que no son enteros no llaman a la intención.
    fireEvent.change(x, { target: { value: "abc" } });
    fireEvent.click(screen.getByRole("button", { name: "Ir" }));
    expect(onAutopilotTo).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert").textContent).toBe(
      "Escribe dos números enteros.",
    );
    onAutopilotTo.mockReturnValueOnce({ ok: false, reason: "current" });
    fireEvent.change(x, { target: { value: "14" } });
    fireEvent.change(y, { target: { value: "-19" } });
    fireEvent.click(screen.getByRole("button", { name: "Ir" }));
    expect(screen.getByRole("alert").textContent).toBe(
      "Ya estás en esas coordenadas.",
    );
  });

  it("WorldMapWindow double click marks and offers the autopilot", () => {
    const onMark = vi.fn();
    const onAutopilotTo = vi.fn<(x: number, y: number) => AutopilotResult>(
      () => ({ ok: true }),
    );
    const canvas = mount(onMark, onAutopilotTo);
    expect(screen.queryByTestId("worldmap-offer")).toBeNull();
    fireEvent.doubleClick(canvas, pointOf(canvas, 5, -19));
    expect(onMark).toHaveBeenCalledWith(5, -19);
    expect(onAutopilotTo).not.toHaveBeenCalled();
    const offer = screen.getByTestId("worldmap-offer");
    expect(offer.textContent).toBe("Ir a 5, -19 con el Autopilot");
    fireEvent.click(offer);
    expect(onAutopilotTo).toHaveBeenCalledWith(5, -19);
  });

  it("WorldMapWindow without autopilot handler hides the Ir a block", () => {
    mount();
    expect(screen.queryByRole("button", { name: "Ir" })).toBeNull();
  });
});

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
  hints: [],
  flags: [],
  hintCategories: [],
  dungeon: null,
};

function mount(
  onMark = vi.fn(),
  onAutopilotTo?: (x: number, y: number) => AutopilotResult,
  view: WorldMapView = VIEW,
): HTMLElement {
  render(
    <WindowManager store={memoryStore()}>
      <WorldMapWindow
        view={view}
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
  const zoom = Number(canvas.dataset.zoom);
  const w = Number(canvas.dataset.cellW) * zoom;
  const h = Number(canvas.dataset.cellH) * zoom;
  return {
    clientX: 776 / 2 + (x - (cx ?? 0)) * w,
    clientY: 474 / 2 + (y - (cy ?? 0)) * h,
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
    // Aviso «x, y» del Flash encima de la casilla (`MapNavigator.refreshMapTooltip`).
    expect(screen.getByTestId("worldmap-tooltip").textContent).toBe("4, -19");
    fireEvent.pointerMove(canvas, pointOf(canvas, 12, -19));
    expect(hover()).toContain("Ciudad de Astrub");
    // Fuera del continente es mar.
    fireEvent.pointerMove(canvas, pointOf(canvas, 12, -30));
    expect(hover()).toContain("Mar o zona sin explorar");
    fireEvent.pointerLeave(canvas);
    expect(hover()).toContain("Pasa el ratón por el mapa");
    expect(screen.queryByTestId("worldmap-tooltip")).toBeNull();
    // El doble clic marca la casilla.
    fireEvent.doubleClick(canvas, pointOf(canvas, 5, -19));
    expect(onMark).toHaveBeenCalledWith(5, -19);
  });

  it("WorldMapWindow zooms within limits", () => {
    const canvas = mount();
    const zoom = screen.getByRole("status", { name: "Zoom" });
    // Sprint 63 (T7): de 10 a 100 % y abre a 50, como el Flash.
    expect(zoom.textContent).toBe("50 %");
    for (let i = 0; i < 12; i++) fireEvent.wheel(canvas, { deltaY: -100 });
    expect(zoom.textContent).toBe("100 %");
    expect(
      screen
        .getByRole("button", { name: "Acercar" })
        .getAttribute("aria-disabled"),
    ).toBe("true");
    for (let i = 0; i < 12; i++) fireEvent.wheel(canvas, { deltaY: 100 });
    expect(zoom.textContent).toBe("10 %");
    fireEvent.click(screen.getByRole("button", { name: "Acercar" }));
    expect(zoom.textContent).toBe("20 %");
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

  it("sprint 53: IH flags show the group member name on hover and phoenix flags stay silent", () => {
    const view: WorldMapView = {
      ...VIEW,
      flags: [
        { kind: "group", x: 14, y: -19, label: "14,-19 (Aeren)" },
        { kind: "phoenix", x: 3, y: -19, label: null },
      ],
    };
    const canvas = mount(vi.fn(), undefined, view);
    fireEvent.pointerMove(canvas, pointOf(canvas, 14, -19));
    expect(
      screen.getAllByTestId("worldmap-flag").map((n) => n.textContent),
    ).toEqual(["14,-19 (Aeren)"]);
    fireEvent.pointerMove(canvas, pointOf(canvas, 3, -19));
    expect(screen.queryAllByTestId("worldmap-flag")).toEqual([]);
  });

  it("sprint 52 (H63): places layer shows a checkbox per category with places and their names on hover", () => {
    const view: WorldMapView = {
      ...VIEW,
      hints: [
        { x: 14, y: -19, gfx: 410, name: "Zaap de Astrub", category: 4 },
        { x: 3, y: -19, gfx: 301, name: "Taller de herrero", category: 3 },
      ],
      hintCategories: [
        { id: 3, name: "Talleres", color: "Green" },
        { id: 4, name: "Varios", color: "Beige" },
        { id: 5, name: "Territorios de conquista", color: "Red" },
      ],
    };
    const canvas = mount(vi.fn(), undefined, view);
    const places = screen.getByTestId("worldmap-places");
    // La 5 no tiene lugares en el continente: no sale.
    expect(places.textContent).toContain("Talleres");
    expect(places.textContent).toContain("Varios");
    expect(places.textContent).not.toContain("conquista");
    fireEvent.pointerMove(canvas, pointOf(canvas, 14, -19));
    expect(
      screen.getAllByTestId("worldmap-hint").map((n) => n.textContent),
    ).toEqual(["Zaap de Astrub"]);
    // Apagar «Varios» quita el nombre del lugar.
    fireEvent.click(screen.getByRole("checkbox", { name: "Varios" }));
    fireEvent.pointerMove(canvas, pointOf(canvas, 13, -19));
    fireEvent.pointerMove(canvas, pointOf(canvas, 14, -19));
    expect(screen.queryAllByTestId("worldmap-hint")).toEqual([]);
    fireEvent.click(screen.getByRole("checkbox", { name: "Varios" }));
  });

  it("sprint 52 (H63): inside a dungeon the window opens on the dungeon plan and toggles back", () => {
    const view: WorldMapView = {
      ...VIEW,
      dungeon: {
        id: 1,
        name: "Mazmorra Jalató",
        rooms: [
          { mapId: 2073, x: 0, y: 0, name: "Sala 1", icon: 900 },
          { mapId: 2074, x: 1, y: 0, name: "Sala 2", icon: null },
        ],
        current: { x: 1, y: 0, name: "Sala 2" },
      },
    };
    mount(vi.fn(), undefined, view);
    const hover = screen.getByTestId("worldmap-hover");
    expect(hover.textContent).toContain("Mazmorra Jalató");
    const toggle = screen.getByTestId("worldmap-dungeon");
    expect(toggle.textContent).toBe("Mapa del mundo");
    fireEvent.click(toggle);
    expect(screen.getByTestId("worldmap-dungeon").textContent).toBe(
      "Plano de la mazmorra",
    );
    expect(screen.getByTestId("worldmap-hover").textContent).not.toContain(
      "Jalató",
    );
  });
});

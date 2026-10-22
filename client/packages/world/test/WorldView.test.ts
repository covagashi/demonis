/**
 * La entrada de `WorldView` sin DOM ni WebGL: `WorldInput` con la `Camera` real y el mismo
 * `pick` que usa `WorldView` (máscara, `pickCell` y objetos de `MapRenderer`).
 */

import { cellToScreen, pickCell } from "@dc/game-core/rules";
import { describe, expect, it } from "vitest";

import { Camera } from "../src/camera";
import { type InputHost, type PointerSample, WorldInput } from "../src/input";
import { MapRenderer } from "../src/map/MapRenderer";
import type { WorldEvent, WorldEventName } from "../src/types";
import { fakeTiles, loadWorldMap } from "./fixtures";

function setup(mapId: number) {
  const map = loadWorldMap(mapId);
  const renderer = new MapRenderer(map, fakeTiles(), {
    animate: false,
    showGrid: false,
    warn: () => {},
  });
  const camera = new Camera(1280, 800);
  camera.setMap(map.width, map.height);
  const events: Array<[WorldEventName, WorldEvent]> = [];
  let cameraChanges = 0;
  const host: InputHost = {
    camera,
    pick(x, y) {
      const world = camera.screenToMap(x, y);
      const inside =
        world.x >= 0 &&
        world.y >= 0 &&
        world.x <= (map.width - 1) * 53 &&
        world.y <= (map.height - 1) * 27;
      return inside
        ? {
            world,
            cellId: pickCell(map, world.x, world.y),
            object: renderer.objectAt(world.x, world.y),
          }
        : { world, cellId: null, object: null };
    },
    setHoverObject: (cell) => renderer.setHover(cell, null),
    emit: (name, e) => events.push([name, e]),
    cameraChanged: () => {
      cameraChanges++;
    },
    setCursor: () => {},
  };
  const input = new WorldInput(host);
  const screenOf = (cell: number, dy = 0) => {
    const p = cellToScreen(cell, map.width, map.cells[cell]?.groundLevel ?? 7);
    return camera.mapToScreen(p.x, p.y + dy);
  };
  let time = 0;
  const at = (s: { x: number; y: number }, button = 0): PointerSample => {
    time += 1000;
    return { x: s.x, y: s.y, button, shift: false, ctrl: false, time };
  };
  return {
    map,
    camera,
    input,
    events,
    screenOf,
    at,
    renderer,
    cameraChanges: () => cameraChanges,
  };
}

describe("WorldView input (sprint 12, T6)", () => {
  it("WorldView emits cellHover only on change", () => {
    const t = setup(10000);
    const c250 = t.screenOf(250);
    t.input.pointerMove(t.at(c250));
    t.input.pointerMove(t.at({ x: c250.x + 2, y: c250.y + 1 }));
    t.input.pointerMove(t.at(t.screenOf(251)));
    t.input.pointerMove(t.at(t.screenOf(251)));
    // Fuera del lienzo y fuera de la máscara: un único paso a `null`.
    t.input.pointerLeave();
    t.input.pointerLeave();
    t.input.pointerMove(t.at({ x: 5, y: 5 }));
    const hovers = t.events.filter(([n]) => n === "cellHover");
    expect(hovers.map(([, e]) => e.cellId)).toEqual([250, 251, null]);
    expect(hovers[0]?.[1].button).toBe(0);
    expect(hovers[0]?.[1].world.x).toBeCloseTo(185.5, 6);
    // Con zoom (rueda) la celda bajo el cursor puede cambiar sin mover el ratón.
    t.input.pointerMove(t.at(c250));
    t.events.length = 0;
    t.input.wheel(c250.x + 30, c250.y, -100, 0);
    expect(t.camera.zoom).toBeCloseTo(1.1, 10);
    expect(t.events.filter(([n]) => n === "cellHover")).toHaveLength(0);
  });

  it("WorldView: click, right click and slop", () => {
    const t = setup(10000);
    const c250 = t.screenOf(250);
    t.input.pointerDown(t.at(c250));
    t.input.pointerUp(t.at({ x: c250.x + 3, y: c250.y }));
    t.input.pointerDown(t.at(c250, 2));
    t.input.pointerUp(t.at(c250, 2));
    // Recorrido de 4 px o más: no es clic.
    t.input.pointerDown(t.at(c250));
    t.input.pointerMove(t.at({ x: c250.x + 6, y: c250.y }));
    t.input.pointerUp(t.at(c250));
    // Central: nunca emite clic.
    t.input.pointerDown(t.at(c250, 1));
    t.input.pointerUp(t.at(c250, 1));
    const clicks = t.events.filter(([n]) => n !== "cellHover");
    expect(clicks.map(([n, e]) => [n, e.cellId, e.button])).toEqual([
      ["cellClick", 250, 0],
      ["cellClick", 250, 2],
    ]);
  });

  it("WorldView: objectClick wins over cellClick", () => {
    const t = setup(7411);
    // Zaap en la celda 297 (interactivo, con espejo); se pulsa por encima del centro.
    const s = t.screenOf(297, -10);
    t.input.pointerMove(t.at(s));
    expect(t.renderer.hoveredCell).toBe(297);
    t.input.pointerDown(t.at(s));
    t.input.pointerUp(t.at(s));
    const click = t.events.find(([n]) => n === "objectClick");
    expect(click?.[1].cellId).toBe(297);
    expect(click?.[1].gfxId).toBe(7000);
    expect(t.events.some(([n]) => n === "cellClick")).toBe(false);
  });

  it("WorldView: middle drag and space drag pan, middle double click resets", () => {
    const t = setup(10000);
    t.camera.setZoom(2);
    const p0 = { panX: t.camera.panX, panY: t.camera.panY };
    t.input.pointerDown(t.at({ x: 600, y: 400 }, 1));
    t.input.pointerMove(t.at({ x: 650, y: 420 }, 1));
    t.input.pointerUp(t.at({ x: 650, y: 420 }, 1));
    expect(t.camera.panX - p0.panX).toBeCloseTo(50, 6);
    expect(t.camera.panY - p0.panY).toBeCloseTo(20, 6);

    t.input.keyDown("Space", false);
    t.input.pointerDown(t.at({ x: 600, y: 400 }));
    t.input.pointerMove(t.at({ x: 590, y: 400 }));
    t.input.pointerUp(t.at({ x: 590, y: 400 }));
    t.input.keyUp("Space");
    expect(t.camera.panX - p0.panX).toBeCloseTo(40, 6);
    expect(t.events.some(([n]) => n === "cellClick")).toBe(false);

    // Espacio mientras se escribe en un campo: no panea.
    t.input.keyDown("Space", true);
    t.input.pointerDown(t.at({ x: 600, y: 400 }));
    t.input.pointerUp(t.at({ x: 600, y: 400 }));
    expect(t.events.some(([n]) => n === "cellClick")).toBe(true);

    const s = { x: 700, y: 300, button: 1, shift: false, ctrl: false };
    t.input.pointerDown({ ...s, time: 10_000 });
    t.input.pointerUp({ ...s, time: 10_050 });
    t.input.pointerDown({ ...s, time: 10_200 });
    t.input.pointerUp({ ...s, time: 10_250 });
    expect(t.camera.zoom).toBe(1);
    expect([t.camera.panX, t.camera.panY]).toEqual([0, 0]);
    expect(t.cameraChanges()).toBeGreaterThan(0);
  });
});

describe("WorldView input drag (sprint 18, T1)", () => {
  it("WorldView: dragDrop only when dropped on another cell", () => {
    const t = setup(10000);
    const c250 = t.screenOf(250);
    const c251 = t.screenOf(251);
    t.input.pointerDown(t.at(c250));
    t.input.pointerMove(t.at(c251));
    t.input.pointerUp(t.at(c251));
    // Vuelve a la celda de origen: no hay `dragDrop`.
    t.input.pointerDown(t.at(c250));
    t.input.pointerMove(t.at(c251));
    t.input.pointerUp(t.at(c250));
    // Con el derecho no se arrastra.
    t.input.pointerDown(t.at(c250, 2));
    t.input.pointerMove(t.at(c251, 2));
    t.input.pointerUp(t.at(c251, 2));
    const drops = t.events.filter(([n]) => n === "dragDrop");
    expect(drops.map(([, e]) => [e.from?.cellId, e.cellId, e.button])).toEqual([
      [250, 251, 0],
    ]);
    expect(t.events.filter(([n]) => n === "cellClick")).toHaveLength(0);
  });
});

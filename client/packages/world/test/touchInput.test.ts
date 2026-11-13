import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Camera } from "../src/camera";
import {
  type InputHost,
  LONG_PRESS_MS,
  type PickResult,
  type PointerSample,
  TOUCH_SLOP_PX,
  WorldInput,
} from "../src/input";
import type { WorldEvent, WorldEventName } from "../src/types";

/**
 * Sprint 55 (T2): entrada táctil del mundo. Tocar es el clic; mantener pulsado medio segundo sin
 * moverse más de 10 px es el clic derecho (con el aro de `touchHold`); dos dedos panean y hacen
 * zoom con la cámara; el ratón no cambia.
 */
function setup(
  pick: PickResult = { world: { x: 0, y: 0 }, cellId: 10, object: null },
) {
  const events: Array<[WorldEventName, WorldEvent]> = [];
  const camera = new Camera(844, 390);
  let changed = 0;
  const host: InputHost = {
    camera,
    pick: () => pick,
    setHoverObject: () => {},
    emit: (name, e) => events.push([name, e]),
    cameraChanged: () => {
      changed++;
    },
    setCursor: () => {},
  };
  const input = new WorldInput(host);
  const touch = (
    id: number,
    x: number,
    y: number,
    extra: Partial<PointerSample> = {},
  ): PointerSample => ({
    x,
    y,
    button: 0,
    shift: false,
    ctrl: false,
    time: 0,
    pointerId: id,
    pointerType: "touch",
    ...extra,
  });
  const names = () => events.map(([name]) => name);
  const clicks = () =>
    events
      .filter(([name]) => name.endsWith("Click"))
      .map(([name, e]) => [name, e.button, e.touch ?? false]);
  const holds = () =>
    events.filter(([name]) => name === "touchHold").map(([, e]) => e.hold);
  return {
    input,
    camera,
    events,
    touch,
    names,
    clicks,
    holds,
    changed: () => changed,
    setPick: (next: PickResult) => {
      pick = next;
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("toque (sprint 55, T2)", () => {
  it("un toque corto es un clic izquierdo marcado como táctil", () => {
    const t = setup();
    t.input.pointerDown(t.touch(1, 100, 100));
    vi.advanceTimersByTime(200);
    t.input.pointerUp(t.touch(1, 103, 102));
    expect(t.clicks()).toEqual([["cellClick", 0, true]]);
    expect(t.holds()).toEqual(["start", "end"]);
  });

  it("el toque no deja hover: ni al pulsar ni al soltar", () => {
    const t = setup();
    t.input.pointerDown(t.touch(1, 100, 100));
    t.input.pointerMove(t.touch(1, 102, 100));
    t.input.pointerUp(t.touch(1, 102, 100));
    t.input.pointerLeave(true);
    expect(t.names().filter((n) => n.endsWith("Hover"))).toEqual([]);
  });

  it("moverse más de 10 px no es un clic", () => {
    const t = setup();
    t.input.pointerDown(t.touch(1, 100, 100));
    t.input.pointerMove(t.touch(1, 100 + TOUCH_SLOP_PX + 1, 100));
    t.input.pointerUp(t.touch(1, 100 + TOUCH_SLOP_PX + 1, 100));
    expect(t.clicks()).toEqual([]);
  });

  it("un toque fuera del mapa llega como cellClick sin celda (el ratón no emite nada)", () => {
    const t = setup({ world: { x: 0, y: 0 }, cellId: null, object: null });
    t.input.pointerDown(t.touch(1, 5, 5));
    t.input.pointerUp(t.touch(1, 5, 5));
    expect(t.events.find(([n]) => n === "cellClick")?.[1].cellId).toBeNull();
    const mouse = { x: 5, y: 5, button: 0, shift: false, ctrl: false, time: 0 };
    const before = t.clicks().length;
    t.input.pointerDown(mouse);
    t.input.pointerUp(mouse);
    expect(t.clicks().length).toBe(before);
  });

  it("el dedo tiembla menos de 10 px y sigue siendo un clic (el ratón solo admite 4)", () => {
    const t = setup();
    t.input.pointerDown(t.touch(1, 100, 100));
    t.input.pointerMove(t.touch(1, 107, 100));
    t.input.pointerUp(t.touch(1, 107, 100));
    expect(t.clicks()).toEqual([["cellClick", 0, true]]);
  });
});

describe("mantener pulsado (sprint 55, T2)", () => {
  it("a los 500 ms es un clic derecho sobre el actor, sin esperar a soltar", () => {
    const t = setup({
      world: { x: 0, y: 0 },
      cellId: 10,
      object: null,
      actorId: 7,
    });
    t.input.pointerDown(t.touch(1, 100, 100));
    vi.advanceTimersByTime(LONG_PRESS_MS - 1);
    expect(t.clicks()).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(t.clicks()).toEqual([["actorClick", 2, true]]);
    expect(t.holds()).toEqual(["start", "fire"]);
    // Soltar tras la pulsación larga no añade el clic izquierdo.
    t.input.pointerUp(t.touch(1, 100, 100));
    expect(t.clicks()).toEqual([["actorClick", 2, true]]);
    expect(t.holds()).toEqual(["start", "fire", "end"]);
  });

  it("mientras se mantiene, lo que sale al pasar el ratón sale en el punto pulsado", () => {
    const t = setup({
      world: { x: 0, y: 0 },
      cellId: 10,
      object: null,
      actorId: 7,
    });
    t.input.pointerDown(t.touch(1, 100, 100));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    const hover = t.events.find(([name]) => name === "actorHover");
    expect(hover?.[1].actorId).toBe(7);
    // El hover va antes que el clic derecho (el aviso se retira al abrir el menú).
    const order = t
      .names()
      .filter((n) => n === "actorHover" || n === "actorClick");
    expect(order).toEqual(["actorHover", "actorClick"]);
    t.input.pointerUp(t.touch(1, 100, 100));
    const last = t.events.filter(([name]) => name === "actorHover").at(-1);
    expect(last?.[1].actorId).toBeUndefined();
  });

  it("sobre un objeto abre su menú como el clic derecho", () => {
    const t = setup({
      world: { x: 0, y: 0 },
      cellId: 10,
      object: { cellId: 11, gfxId: 9 },
    });
    t.input.pointerDown(t.touch(1, 100, 100));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(t.clicks()).toEqual([["objectClick", 2, true]]);
  });

  it("moverse más de 10 px antes de los 500 ms la anula", () => {
    const t = setup();
    t.input.pointerDown(t.touch(1, 100, 100));
    vi.advanceTimersByTime(300);
    t.input.pointerMove(t.touch(1, 100, 112));
    vi.advanceTimersByTime(400);
    expect(t.clicks()).toEqual([]);
    expect(t.holds()).toEqual(["start", "end"]);
  });

  it("un segundo dedo la anula", () => {
    const t = setup();
    t.input.pointerDown(t.touch(1, 100, 100));
    t.input.pointerDown(t.touch(2, 200, 100));
    vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    t.input.pointerUp(t.touch(2, 200, 100));
    t.input.pointerUp(t.touch(1, 100, 100));
    expect(t.clicks()).toEqual([]);
  });

  it("cancelar (el navegador se queda el gesto) no deja temporizadores", () => {
    const t = setup();
    t.input.pointerDown(t.touch(1, 100, 100));
    t.input.cancel();
    vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(t.clicks()).toEqual([]);
    expect(t.holds()).toEqual(["start", "end"]);
  });

  it("arrastrar un dedo de una celda a otra sigue siendo el arrastre de la colocación", () => {
    const t = setup();
    t.input.pointerDown(t.touch(1, 100, 100));
    t.setPick({ world: { x: 0, y: 0 }, cellId: 20, object: null });
    t.input.pointerMove(t.touch(1, 140, 100));
    t.input.pointerUp(t.touch(1, 140, 100));
    const drop = t.events.find(([name]) => name === "dragDrop");
    expect(drop?.[1].cellId).toBe(20);
    expect(drop?.[1].from?.cellId).toBe(10);
  });
});

describe("dos dedos (sprint 55, T2)", () => {
  it("pellizcar acerca la cámara anclada en el punto medio, dentro de [1, 3]", () => {
    const t = setup();
    t.input.pointerDown(t.touch(1, 400, 200));
    t.input.pointerDown(t.touch(2, 500, 200));
    t.input.pointerMove(t.touch(2, 600, 200));
    expect(t.camera.zoom).toBeCloseTo(2, 5);
    t.input.pointerMove(t.touch(2, 2000, 200));
    expect(t.camera.zoom).toBe(3);
    expect(t.clicks()).toEqual([]);
    expect(t.changed()).toBeGreaterThan(0);
  });

  it("arrastrar con dos dedos no mueve un mapa que cabe (zoom 1) y sí uno ampliado", () => {
    const t = setup();
    const fit = { x: t.camera.panX, y: t.camera.panY };
    t.input.pointerDown(t.touch(1, 400, 200));
    t.input.pointerDown(t.touch(2, 500, 200));
    t.input.pointerMove(t.touch(1, 450, 230));
    t.input.pointerMove(t.touch(2, 550, 230));
    // Cada dedo llega por separado, pero al final la distancia es la de antes: zoom 1 y sin paneo.
    expect(t.camera.zoom).toBeCloseTo(1, 6);
    expect(t.camera.panX).toBeCloseTo(fit.x, 4);
    expect(t.camera.panY).toBeCloseTo(fit.y, 4);
    // Ampliado, el arrastre mueve la vista lo mismo que los dedos.
    t.input.pointerMove(t.touch(2, 650, 230));
    const before = { x: t.camera.panX, y: t.camera.panY };
    t.input.pointerMove(t.touch(1, 440, 220));
    t.input.pointerMove(t.touch(2, 640, 220));
    expect(t.camera.panX - before.x).toBeCloseTo(-10, 5);
    expect(t.camera.panY - before.y).toBeCloseTo(-10, 5);
  });

  it("tras un gesto de dos dedos, el dedo que queda no hace clic al soltar", () => {
    const t = setup();
    t.input.pointerDown(t.touch(1, 400, 200));
    t.input.pointerDown(t.touch(2, 500, 200));
    t.input.pointerUp(t.touch(2, 500, 200));
    t.input.pointerUp(t.touch(1, 400, 200));
    expect(t.clicks()).toEqual([]);
    // El siguiente toque ya es un clic normal.
    t.input.pointerDown(t.touch(3, 300, 200));
    t.input.pointerUp(t.touch(3, 300, 200));
    expect(t.clicks()).toEqual([["cellClick", 0, true]]);
  });
});

describe("el ratón no cambia (sprint 55, T2)", () => {
  it("pulsar el izquierdo mucho rato sigue siendo un clic izquierdo al soltar", () => {
    const t = setup();
    const mouse = (x: number): PointerSample => ({
      x,
      y: 100,
      button: 0,
      shift: false,
      ctrl: false,
      time: 0,
      pointerId: 1,
      pointerType: "mouse",
    });
    t.input.pointerDown(mouse(100));
    vi.advanceTimersByTime(LONG_PRESS_MS * 3);
    t.input.pointerUp(mouse(101));
    expect(t.clicks()).toEqual([["cellClick", 0, false]]);
    expect(t.holds()).toEqual([]);
  });

  it("sin pointerType (como hasta ahora) es ratón", () => {
    const t = setup();
    const sample = {
      x: 1,
      y: 1,
      button: 0,
      shift: false,
      ctrl: false,
      time: 0,
    };
    t.input.pointerDown(sample);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    t.input.pointerUp(sample);
    expect(t.clicks()).toEqual([["cellClick", 0, false]]);
  });
});

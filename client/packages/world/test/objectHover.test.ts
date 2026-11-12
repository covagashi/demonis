import { describe, expect, it } from "vitest";

import { Camera } from "../src/camera";
import { type InputHost, type PickResult, WorldInput } from "../src/input";
import type { WorldEvent, WorldEventName } from "../src/types";

/** Sprint 54 (T5): `objectHover` entra en un objeto interactivo y sale de él; el actor gana al objeto. */
function setup() {
  const events: Array<[WorldEventName, WorldEvent]> = [];
  let pick: PickResult = { world: { x: 0, y: 0 }, cellId: 10, object: null };
  const host: InputHost = {
    camera: new Camera(1280, 800),
    pick: () => pick,
    setHoverObject: () => {},
    emit: (name, e) => events.push([name, e]),
    cameraChanged: () => {},
    setCursor: () => {},
  };
  const input = new WorldInput(host);
  const move = (next: PickResult): void => {
    pick = next;
    input.pointerMove({
      x: 5,
      y: 5,
      button: 0,
      shift: false,
      ctrl: false,
      time: 1,
    });
  };
  const hovers = () =>
    events
      .filter(([name]) => name === "objectHover")
      .map(([, e]) => [e.cellId, e.gfxId ?? null]);
  return { move, hovers };
}

describe("objectHover (sprint 54)", () => {
  it("emits on entering an interactive object and with null on leaving it", () => {
    const t = setup();
    t.move({
      world: { x: 0, y: 0 },
      cellId: 10,
      object: { cellId: 11, gfxId: 7 },
    });
    t.move({ world: { x: 0, y: 0 }, cellId: 12, object: null });
    expect(t.hovers()).toEqual([
      [11, 7],
      [null, null],
    ]);
  });

  it("does not repeat while the pointer stays on the same object", () => {
    const t = setup();
    const over: PickResult = {
      world: { x: 0, y: 0 },
      cellId: 10,
      object: { cellId: 11, gfxId: 7 },
    };
    t.move(over);
    t.move(over);
    expect(t.hovers()).toEqual([[11, 7]]);
  });

  it("the actor wins over the object", () => {
    const t = setup();
    t.move({
      world: { x: 0, y: 0 },
      cellId: 10,
      object: { cellId: 11, gfxId: 7 },
      actorId: 3,
    });
    expect(t.hovers()).toEqual([]);
  });
});

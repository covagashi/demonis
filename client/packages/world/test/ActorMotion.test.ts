/**
 * Movimiento de actores en pantalla (sprint 14, T5): `ActorMotion` (puro) y su uso por
 * `ActorLayer` sin WebGL. Mapa real 7411 de `fixtures/maps/`.
 */

import type { ActorMovement } from "@dc/game-core";
import {
  dirAt,
  findPath,
  movementTimeline,
  positionAt,
} from "@dc/game-core/rules";
import { Container } from "pixi.js";
import { describe, expect, it } from "vitest";

import { ActorLayer } from "../src/actors/ActorLayer";
import { ActorMotion } from "../src/actors/ActorMotion";
import { spriteZIndex } from "../src/layers";
import type { WorldActorModel } from "../src/types";
import { fakeSprites, look } from "./actorFixtures";
import { loadWorldMap } from "./fixtures";

const map = loadWorldMap(7411);
const STARTED_AT = 10_000;
/** Deja que terminen las cargas de páginas de `setAnim` (asíncronas). */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function movementOf(from: number, to: number, mode?: "walk" | "run") {
  const path = findPath(map, from, to, { fight: false, diagonals: false });
  if (path === null) throw new Error(`sin camino ${from} a ${to}`);
  const cells = [from, ...path];
  const resolved = mode ?? (cells.length > 3 ? "run" : "walk");
  const timeline = movementTimeline(map, cells, {
    mode: resolved,
    mounted: false,
  });
  const movement: ActorMovement = {
    gaId: 1,
    cells,
    startedAt: STARTED_AT,
    mode: resolved,
    mounted: false,
    timeline,
  };
  return movement;
}

describe("ActorMotion (sprint 14, T5)", () => {
  it("ActorMotion: position follows timeline", () => {
    const m = movementOf(400, 457, "walk");
    const motion = new ActorMotion(m);
    expect(m.timeline.steps.length).toBeGreaterThan(3);
    for (const t of [0, 288, 576, m.timeline.totalMs / 2]) {
      const s = motion.sample(STARTED_AT + t);
      const want = positionAt(m.timeline, t);
      expect(s.pos?.x).toBeCloseTo(want.x, 6);
      expect(s.pos?.y).toBeCloseTo(want.y, 6);
      expect(s.dir).toBe(dirAt(m.timeline, t));
      expect(s.anim).toBe("walk");
      expect(s.done).toBe(false);
    }
    const end = motion.sample(STARTED_AT + m.timeline.totalMs);
    expect(end.done).toBe(true);
    expect(end.anim).toBe("static");
    expect(end.logicalCell).toBe(457);
    // Celda lógica: la del último paso empezado.
    const started = m.timeline.steps.filter((s) => s.startMs <= 288);
    expect(motion.sample(STARTED_AT + 288).logicalCell).toBe(
      started[started.length - 1]?.cell,
    );
    // `run` cuando el camino supera el límite.
    const run = new ActorMotion(movementOf(400, 457, "run"));
    expect(run.sample(STARTED_AT + 100).anim).toBe("run");
  });

  it("ActorMotion: rebuild mid move keeps position", async () => {
    const m = movementOf(400, 457, "walk");
    const at = 288;
    const model: WorldActorModel = {
      id: 5,
      cell: 457,
      dir: m.timeline.steps[m.timeline.steps.length - 1]?.dir ?? 1,
      look: look(),
      followers: [],
      anim: null,
      movement: m,
      label: null,
      addedSeq: 1,
    };
    const object2 = new Container();
    const layer = new ActorLayer({
      map,
      object2,
      overlay: new Container(),
      sprites: fakeSprites(),
      animate: false,
      options: { showAllNames: false, viewAllMonstersInGroup: false },
      now: () => 0,
      sessionNow: () => STARTED_AT + at,
      warn: () => {},
      onAnimEvent: () => {},
      createLabel: () => new Container(),
    });
    layer.add(model);
    await layer.ready();
    const root = layer.view(5)?.root;
    const expected = positionAt(m.timeline, at);
    expect(root?.x).toBeCloseTo(expected.x, 6);
    expect(root?.y).toBeCloseTo(expected.y, 6);
    // Ni en el origen ni en el destino.
    const first = m.timeline.steps[0]?.from;
    const last = m.timeline.steps[m.timeline.steps.length - 1]?.to;
    expect(root?.x === first?.x && root?.y === first?.y).toBe(false);
    expect(root?.x === last?.x && root?.y === last?.y).toBe(false);
    layer.destroy();
  });

  it("ActorMotion: zIndex switches at step start when going down", async () => {
    // Bajando por la pantalla el id de celda crece: el `zIndex` cambia al EMPEZAR cada paso.
    const m = movementOf(400, 457, "walk");
    const [s1, s2] = m.timeline.steps;
    if (s1 === undefined || s2 === undefined) throw new Error("faltan pasos");
    expect(s2.cell).toBeGreaterThan(s1.cell);
    expect(s2.depthAt).toBe("start");
    const motion = new ActorMotion(m);
    expect(motion.sample(STARTED_AT + s2.startMs - 0.01).depthCell).toBe(
      s1.cell,
    );
    expect(motion.sample(STARTED_AT + s2.startMs + 0.01).depthCell).toBe(
      s2.cell,
    );

    let now = STARTED_AT;
    const layer = new ActorLayer({
      map,
      object2: new Container(),
      overlay: new Container(),
      sprites: fakeSprites(),
      animate: false,
      options: { showAllNames: false, viewAllMonstersInGroup: false },
      now: () => 0,
      sessionNow: () => now,
      warn: () => {},
      onAnimEvent: () => {},
      createLabel: () => new Container(),
    });
    const base: WorldActorModel = {
      id: 5,
      cell: 400,
      dir: 1,
      look: look(),
      followers: [],
      anim: null,
      movement: null,
      label: null,
      addedSeq: 1,
    };
    layer.add(base);
    await layer.ready();
    layer.change({ ...base, cell: 457, movement: m });
    layer.move(5, m);
    const k = (layer.view(5)?.root.zIndex ?? 0) - spriteZIndex(s1.cell, 0);
    expect(k).toBe(0);
    now = STARTED_AT + s2.startMs - 0.01;
    layer.tick(0);
    expect(layer.view(5)?.root.zIndex).toBe(spriteZIndex(s1.cell, 0));
    now = STARTED_AT + s2.startMs + 0.01;
    layer.tick(0);
    expect(layer.view(5)?.root.zIndex).toBe(spriteZIndex(s2.cell, 0));
    // Al terminar queda en reposo en la celda final.
    now = STARTED_AT + m.timeline.totalMs + 1;
    layer.tick(0);
    expect(layer.view(5)?.root.zIndex).toBe(spriteZIndex(457, 0));

    // Subiendo, el `zIndex` cambia al TERMINAR el paso.
    const up = movementOf(457, 400, "walk");
    const [u1] = up.timeline.steps;
    if (u1 === undefined) throw new Error("faltan pasos");
    expect(u1.depthAt).toBe("end");
    const upMotion = new ActorMotion(up);
    expect(upMotion.sample(STARTED_AT + u1.endMs - 0.01).depthCell).toBe(457);
    expect(upMotion.sample(STARTED_AT + u1.endMs + 0.01).depthCell).toBe(
      u1.cell,
    );
    layer.destroy();
  });

  it("ActorMotion: followers walk 200 ms behind the parent and stop next to it", async () => {
    const m = movementOf(400, 457, "run");
    const base: WorldActorModel = {
      id: 5,
      cell: 400,
      dir: 1,
      look: look(),
      followers: [
        { look: look(), childIndex: 1, linkedTo: "actor", role: "follower" },
      ] as WorldActorModel["followers"],
      anim: null,
      movement: null,
      label: null,
      addedSeq: 1,
    };
    let now = STARTED_AT;
    const layer = new ActorLayer({
      map,
      object2: new Container(),
      overlay: new Container(),
      sprites: fakeSprites(),
      animate: false,
      options: { showAllNames: false, viewAllMonstersInGroup: false },
      now: () => 0,
      sessionNow: () => now,
      warn: () => {},
      onAnimEvent: () => {},
      createLabel: () => new Container(),
    });
    layer.add(base);
    await layer.ready();
    const follower = () => layer.linkedViews(5)[0]?.root;
    const start = { x: follower()?.x, y: follower()?.y };
    layer.change({ ...base, cell: 457, dir: 3, movement: m });
    layer.move(5, m);
    // 100 ms: el padre ya anda y el seguidor sigue quieto (retardo de 200 ms o más).
    now = STARTED_AT + 100;
    layer.tick(0);
    expect(layer.view(5)?.root.x).not.toBe(start.x);
    expect(follower()?.x).toBeCloseTo(start.x as number, 6);
    expect(follower()?.y).toBeCloseTo(start.y as number, 6);
    // Mucho después: todos quietos, el seguidor junto al padre y sin movimiento.
    now = STARTED_AT + 10_000;
    layer.tick(0);
    await flush();
    expect(follower()?.x).not.toBe(start.x);
    expect(layer.view(5)?.anim).toBe("static");
    layer.destroy();
  });

  it("ActorMotion: a follower restarts from where it is when the parent moves again", async () => {
    const m = movementOf(400, 457, "run");
    const base: WorldActorModel = {
      id: 5,
      cell: 400,
      dir: 1,
      look: look(),
      followers: [
        { look: look(), childIndex: 1, linkedTo: "actor", role: "follower" },
      ] as WorldActorModel["followers"],
      anim: null,
      movement: null,
      label: null,
      addedSeq: 1,
    };
    let now = STARTED_AT;
    const layer = new ActorLayer({
      map,
      object2: new Container(),
      overlay: new Container(),
      sprites: fakeSprites(),
      animate: false,
      options: { showAllNames: false, viewAllMonstersInGroup: false },
      now: () => 0,
      sessionNow: () => now,
      warn: () => {},
      onAnimEvent: () => {},
      createLabel: () => new Container(),
    });
    layer.add(base);
    await layer.ready();
    const follower = () => layer.linkedViews(5)[0]?.root;
    layer.change({ ...base, cell: 457, dir: 3, movement: m });
    layer.move(5, m);
    // A mitad del camino del seguidor (arranca 200 ms después del padre).
    now = STARTED_AT + 200 + 150;
    layer.tick(0);
    const mid = { x: follower()?.x as number, y: follower()?.y as number };
    // El padre vuelve a moverse antes de que el seguidor llegue a su destino anterior.
    const back = { ...movementOf(457, 400, "run"), startedAt: now };
    layer.change({ ...base, cell: 400, dir: 5, movement: back });
    layer.move(5, back);
    layer.tick(0);
    // Sigue donde estaba: no salta a su destino anterior ni al origen del padre.
    expect(follower()?.x).toBeCloseTo(mid.x, 6);
    expect(follower()?.y).toBeCloseTo(mid.y, 6);
    layer.destroy();
  });

  it("ActorMotion: a forced animation runs until its end and returns to static", async () => {
    let now = 0;
    const layer = new ActorLayer({
      map,
      object2: new Container(),
      overlay: new Container(),
      sprites: fakeSprites(),
      animate: false,
      options: { showAllNames: false, viewAllMonstersInGroup: false },
      now: () => 0,
      sessionNow: () => now,
      warn: () => {},
      onAnimEvent: () => {},
      createLabel: () => new Container(),
    });
    const base: WorldActorModel = {
      id: 5,
      cell: 400,
      dir: 1,
      look: look(),
      followers: [],
      anim: null,
      movement: null,
      label: null,
      addedSeq: 1,
    };
    layer.add(base);
    await layer.ready();
    layer.setForcedAnim(5, { name: "walk", loop: true, until: 1000 });
    await flush();
    expect(layer.view(5)?.anim).toBe("walk");
    now = 1000;
    layer.tick(0);
    await flush();
    expect(layer.view(5)?.anim).toBe("static");
    layer.destroy();
  });
});

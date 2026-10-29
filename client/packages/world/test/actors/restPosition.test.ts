/**
 * Prueba manual del 29-oct-2026, hallazgo 11: con el movimiento terminado, cada sprite está en la
 * celda de su modelo (invariante del Flash: `GTM` coloca con `setSpritePosition` a todo luchador
 * cuya secuencia no está en curso, `dofus/aks/Game.as:477-486`).
 */

import type { ActorMovement } from "@dc/game-core";
import {
  cellToScreen,
  findPath,
  movementTimeline,
  spriteYOffset,
} from "@dc/game-core/rules";
import { Container } from "pixi.js";
import { describe, expect, it } from "vitest";

import { ActorLayer } from "../../src/actors/ActorLayer";
import type { WorldActorModel } from "../../src/types";
import { fakeSprites, look } from "../actorFixtures";
import { loadWorldMap } from "../fixtures";

const map = loadWorldMap(10000);
const T0 = 50_000;

function walk(from: number, to: number, startedAt: number): ActorMovement {
  const path = findPath(map, from, to, { fight: true, diagonals: false });
  if (path === null) throw new Error(`sin camino ${from} a ${to}`);
  const cells = [from, ...path];
  const timeline = movementTimeline(map, cells, {
    mode: "run",
    mounted: false,
  });
  return { gaId: 0, cells, startedAt, mode: "run", mounted: false, timeline };
}

function rest(cell: number): { x: number; y: number } {
  const c = map.cells[cell];
  const p = cellToScreen(cell, map.width, c?.groundLevel ?? 7);
  return { x: p.x, y: p.y + (c === undefined ? 0 : spriteYOffset(c)) };
}

async function setup(cell: number) {
  const clock = { t: T0 };
  const layer = new ActorLayer({
    map,
    object2: new Container(),
    overlay: new Container(),
    sprites: fakeSprites(),
    animate: false,
    options: { showAllNames: false, viewAllMonstersInGroup: false },
    now: () => clock.t,
    sessionNow: () => clock.t,
    warn: () => {},
    onAnimEvent: () => {},
    createLabel: () => new Container(),
  });
  const model: WorldActorModel = {
    id: -1,
    cell,
    dir: 1,
    look: look(),
    followers: [],
    anim: null,
    movement: null,
    label: null,
    addedSeq: 1,
  };
  layer.add(model);
  await layer.ready();
  return { layer, model, clock };
}

const at = (layer: ActorLayer) => {
  const root = layer.view(-1)?.root;
  return { x: root?.x, y: root?.y };
};

describe("sprite en la celda del modelo (prueba manual, hallazgo 11)", () => {
  it("a stale movement does not leave the sprite on the path", async () => {
    const { layer, model, clock } = await setup(36);
    // Primer camino: el sprite empieza a andar (un fotograma en el origen).
    const first = walk(36, 81, clock.t);
    const moved = { ...model, cell: 81, movement: first };
    layer.change(moved);
    layer.move(-1, first);
    // Sin fotogramas (ventana en segundo plano) el sprite sigue en el origen. El mismo diff se
    // vuelve a aplicar pasada la holgura (`duración + 3 s`): la capa da el movimiento por
    // vencido y lo suelta sin colocar el sprite.
    clock.t += first.timeline.totalMs + 5000;
    layer.move(-1, first);
    clock.t += 60_000;
    layer.tick(clock.t);
    expect(at(layer)).toEqual(rest(81));
  });

  it("a sprite with no motion is put back on its cell", async () => {
    const { layer, clock } = await setup(36);
    const root = layer.view(-1)?.root;
    // Cualquier desplazamiento sin animación en curso (lo que dejó el hallazgo 11).
    root?.position.set(0, 0);
    clock.t += 16;
    layer.tick(clock.t);
    expect(at(layer)).toEqual(rest(36));
  });

  it("finishing a motion that already ended puts the sprite on its cell", async () => {
    const { layer, model, clock } = await setup(36);
    const first = walk(36, 81, clock.t);
    layer.change({ ...model, cell: 81, movement: first });
    layer.move(-1, first);
    clock.t += first.timeline.totalMs + 1;
    layer.tick(clock.t);
    layer.view(-1)?.root.position.set(1, 1);
    // `actor.moved` con `null` (`GTM` que corrige la celda) sin animación en curso.
    layer.move(-1, null);
    expect(at(layer)).toEqual(rest(81));
  });
});

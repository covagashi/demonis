/**
 * Movimiento de los efectos por `displayType` sin WebGL (sprint 18, T4;
 * `ank/battlefield/VisualEffectHandler.as:26-232`): la parábola del proyectil de 30 y 31.
 */

import type { SpellFxLibrary, SpellFxMeta } from "@dc/assets-runtime";
import { Container, Rectangle, Texture, TextureSource } from "pixi.js";
import { describe, expect, it } from "vitest";

import {
  PROJECTILE_LIFT,
  ProjectilePath,
  SpellFxPlayer,
} from "../../src/fight/SpellFxPlayer";

/** Recorre la parábola hasta el impacto: pasos y la altura mínima (la cima, `y` negativa). */
function fly(dx: number, dy: number, dt: number) {
  const path = new ProjectilePath(dx, dy, dt);
  const samples = [];
  for (let i = 0; i < 500; i++) {
    const s = path.next();
    samples.push(s);
    if (s.arrived) break;
  }
  return { path, samples, top: Math.min(...samples.map((s) => s.y)) };
}

const tex = new TextureSource({ width: 8, height: 8, resolution: 2 });
const texture = new Texture({
  source: tex,
  frame: new Rectangle(0, 0, 8, 8),
  orig: new Rectangle(0, 0, 8, 8),
  defaultAnchor: { x: 0.5, y: 0.5 },
});

/** Efecto horneado de 30/31: `move` en bucle de 2 frames y `shoot` de 3 sin bucle. */
const bakedMeta: SpellFxMeta = {
  gfx: "7",
  cls: "timeline",
  anchor: null,
  params: [],
  program: null,
  symbols: {
    move: {
      kind: "baked",
      frames: 2,
      loopFrom: 0,
      leadIn: 0,
      boundsPx: [-4, 4, -4, 4],
      anchorOffset: null,
      bakedFrames: [
        { tex: "f0", origin: [2, 2] },
        { tex: "f1", origin: [2, 2] },
      ],
      events: [],
    },
    shoot: {
      kind: "baked",
      frames: 3,
      loopFrom: null,
      leadIn: 0,
      boundsPx: [-4, 4, -4, 4],
      anchorOffset: null,
      bakedFrames: [
        { tex: "f2", origin: [2, 2] },
        { tex: "f3", origin: [2, 2] },
        { tex: "f4", origin: [2, 2] },
      ],
      events: [{ frame: 2, type: "stop" }],
    },
  },
};

describe("SpellFxPlayer (sprint 18, T4)", () => {
  it("SpellFxPlayer: projectile parabola for 30 and 31", async () => {
    // 30: salida a -45°, más alta y más lenta; 31: salida a -9°, casi recta.
    const p30 = fly(200, 0, 30);
    const p31 = fly(200, 0, 31);
    expect(p30.path.start).toBeCloseTo(-Math.PI / 4, 9);
    expect(p31.path.start).toBeCloseTo(-0.05 * Math.PI, 9);
    expect(p30.path.speed).toBeCloseTo(0.675 / 3, 12);
    expect(p31.path.speed).toBeCloseTo(0.5 / 3, 12);
    // Sale del lanzador y acaba exactamente en el destino.
    expect(p30.samples[0]).toMatchObject({ x: 0, y: 0, arrived: false });
    expect(p30.samples.at(-1)).toMatchObject({ x: 200, y: 0, arrived: true });
    expect(p31.samples.at(-1)).toMatchObject({ x: 200, y: 0, arrived: true });
    // Pasos hasta el impacto: t = 200 / vx con vx = sqrt(4,905 * 200² / |0 - tan(salida) * 200|).
    const steps = (start: number, speed: number) =>
      Math.floor(
        200 /
          Math.sqrt((4.905 * 200 ** 2) / Math.abs(Math.tan(start) * 200)) /
          speed,
      ) + 2;
    expect(p30.samples).toHaveLength(steps(-Math.PI / 4, 0.675 / 3));
    expect(p31.samples).toHaveLength(steps(-0.05 * Math.PI, 0.5 / 3));
    expect(p30.samples).toHaveLength(30);
    expect(p31.samples).toHaveLength(17);
    // Cima: unos 50 px sobre la línea en 30 y unos 8 en 31.
    expect(p30.top).toBeCloseTo(-50, 0);
    expect(p31.top).toBeLessThan(-7);
    expect(p31.top).toBeGreaterThan(-9);
    // Rotación: sube al salir y baja al llegar.
    expect(p30.samples[0]?.rot).toBeCloseTo(-45, 6);
    expect(p30.samples.at(-2)?.rot ?? 0).toBeGreaterThan(0);

    // Espejo si `dx <= 0`, y también en vertical si `dx == 0` y `dy < 0`.
    const left = new ProjectilePath(-120, 30, 30);
    expect([left.mirrorX, left.mirrorY, left.xDest, left.yDest]).toEqual([
      true,
      false,
      120,
      30,
    ]);
    const up = new ProjectilePath(0, -80, 31);
    expect([up.mirrorX, up.mirrorY, up.yDest]).toEqual([true, true, 80]);

    // Horneado: `move` sigue la parábola desde `y - 10`; al llegar, `shoot` en el destino y `end`.
    const library: SpellFxLibrary = {
      load: async () => bakedMeta,
      texture: () => texture,
    };
    const player = new SpellFxPlayer({ library, warn: () => {} });
    const layer = new Container();
    let endedAt: number | null = null;
    let t = 0;
    player.play(
      {
        kind: "spell",
        casterId: 1,
        casterCell: 10,
        cell: 20,
        gfx: "7",
        level: 1,
        displayType: 30,
        casterAnim: null,
        inFront: true,
      },
      {
        layer,
        actorPos: () => ({ x: -100, y: 40 }),
        cellPos: () => ({ x: 100, y: 40 }),
      },
      t,
      {
        onEnd: () => {
          endedAt = t;
        },
      },
    );
    await Promise.resolve();
    await Promise.resolve();
    player.tick(t);
    const root = layer.children[0] as Container;
    expect([root.x, root.y, root.scale.x]).toEqual([
      -100,
      40 - PROJECTILE_LIFT,
      1,
    ]);
    const move = root.children[0] as Container;
    expect([move.x, move.y]).toEqual([0, 0]);
    // Frame 10: en vuelo, por encima de la línea.
    t = (10 * 1000) / 60;
    player.tick(t);
    expect(move.y).toBeLessThan(0);
    expect(move.x).toBeCloseTo(p30.samples[10]?.x ?? Number.NaN, 6);
    expect(endedAt).toBeNull();
    // Impacto en el frame 29 (el 30.º paso).
    t = (29 * 1000) / 60;
    player.tick(t);
    expect(endedAt).toBe(t);
    expect(move.visible).toBe(false);
    const shoot = root.children[1] as Container;
    expect([shoot.x, shoot.y]).toEqual([200, 0]);
    // `shoot` acaba con su `stop`: el efecto se quita.
    t = (32 * 1000) / 60;
    player.tick(t);
    expect(player.count).toBe(0);
    expect(layer.children).toHaveLength(0);
  });
});

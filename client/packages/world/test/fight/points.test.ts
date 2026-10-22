/** Números flotantes sin DOM (sprint 18, T4): cola por actor, subida y desvanecimiento. */

import { Container } from "pixi.js";
import { describe, expect, it } from "vitest";

import {
  POINTS_COLORS,
  POINTS_RISE,
  Points,
  pointsPose,
} from "../../src/fight/Points";
import { fakeViews } from "./fightFixtures";

describe("Points (sprint 18, T4)", () => {
  it("Points: queue per actor", () => {
    const overlay = new Container();
    const created: Array<{ text: string; color: number }> = [];
    const points = new Points(
      overlay,
      fakeViews([
        { id: 1, x: 100, y: 50, z: 0 },
        { id: 2, x: 200, y: 80, z: 0 },
      ]),
      {
        createText: (text, color) => {
          created.push({ text, color });
          return new Container();
        },
      },
    );

    points.add(
      { kind: "points", actorId: 1, text: " -12", style: "damage" },
      0,
    );
    points.add({ kind: "points", actorId: 1, text: "+8", style: "heal" }, 0);
    points.add({ kind: "points", actorId: 2, text: "-2", style: "ap" }, 0);

    // Uno a la vez por actor; actores distintos en paralelo.
    expect(created).toEqual([
      { text: "-12", color: POINTS_COLORS.damage },
      { text: "-2", color: POINTS_COLORS.ap },
    ]);
    expect(points.pendingOf(1)).toBe(1);
    expect(points.pendingOf(2)).toBe(0);
    const first = points.shownOf(1);
    expect(first?.x).toBe(100);
    // Sobre la cabeza: `y + yMin - 10`.
    expect(first?.y).toBe(50 - 60 - 10);

    // A 200 ms ha subido 7,5 px y aún es opaco; a 650 ms se está desvaneciendo.
    points.tick(200);
    expect(first?.y).toBeCloseTo(50 - 70 - POINTS_RISE * (200 / 800), 6);
    expect(first?.alpha).toBe(1);
    points.tick(650);
    expect(first?.alpha).toBeCloseTo(0.5, 6);

    // A los 800 ms se va el primero y empieza el siguiente del mismo actor.
    points.tick(800);
    expect(created).toHaveLength(3);
    expect(created[2]).toEqual({ text: "+8", color: POINTS_COLORS.heal });
    expect(points.shownOf(1)).not.toBe(first);
    expect(points.shownOf(2)).toBeNull();
    expect(points.idle()).toBe(false);

    points.tick(1600);
    expect(points.idle()).toBe(true);
    expect(overlay.children).toHaveLength(0);

    // Pose: 30 px en 800 ms, alfa 1 hasta los 500 ms y 0 a los 800.
    expect(pointsPose(0)).toEqual({ dy: -0, alpha: 1 });
    expect(pointsPose(500).alpha).toBe(1);
    expect(pointsPose(800)).toEqual({ dy: -30, alpha: 0 });
  });
});

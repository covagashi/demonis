/** Círculos de equipo, marca de listo e invisibles sin WebGL (sprint 18, T4). */

import { Container } from "pixi.js";
import { describe, expect, it } from "vitest";

import { TEAM_COLORS } from "../../src/fight/constants";
import { HIDDEN_ALPHA, TeamMarks } from "../../src/fight/TeamMarks";
import { fakeViews, fightModel } from "./fightFixtures";

describe("TeamMarks (sprint 18, T4)", () => {
  it("TeamMarks: circles after GS only", () => {
    const object2 = new Container();
    const overlay = new Container();
    const views = fakeViews([
      { id: 1, x: 100, y: 50, z: 31230 },
      { id: 2, x: 200, y: 80, z: 31130 },
      { id: 3, x: 300, y: 90, z: 20030 },
    ]);
    const marks = new TeamMarks(object2, overlay, views);

    // Colocación: sin círculos, con la marca de listo del que pulsó «Listo».
    marks.setModel(fightModel({ phase: "placement", ready: new Set([2]) }));
    expect(marks.circleOf(1)).toBeUndefined();
    expect(marks.circleOf(2)).toBeUndefined();
    expect(object2.children).toHaveLength(0);
    expect(marks.readyOf(2)?.parent).toBe(overlay);
    expect(marks.readyOf(1)).toBeUndefined();
    expect(marks.readyOf(2)?.x).toBe(200);
    // Sobre la cabeza: `y + yMin - 10`.
    expect(marks.readyOf(2)?.y).toBe(80 - 60 - 10);

    // `GS`: círculo de su color bajo cada luchador, `zIndex` del actor menos 1; fuera la de listo.
    marks.setModel(
      fightModel({
        phase: "active",
        showTeamCircles: true,
        ready: new Set([2]),
      }),
    );
    expect(marks.readyOf(2)).toBeUndefined();
    const c1 = marks.circleOf(1);
    const c2 = marks.circleOf(2);
    expect(c1?.parent).toBe(object2);
    expect(c1?.label).toBe(`teamCircle:${TEAM_COLORS[0]}`);
    expect(c2?.label).toBe(`teamCircle:${TEAM_COLORS[1]}`);
    expect([c1?.x, c1?.y, c1?.zIndex]).toEqual([100, 50, 31229]);
    expect([c2?.x, c2?.y, c2?.zIndex]).toEqual([200, 80, 31129]);
    // Un actor que no lucha no lleva círculo.
    expect(marks.circleOf(3)).toBeUndefined();

    // El círculo sigue al actor.
    views.views.get(1)?.root.position.set(110, 55);
    marks.tick();
    expect([c1?.x, c1?.y]).toEqual([110, 55]);

    // Invisibles: el del equipo del jugado al 40 %, el rival oculto y sin círculo.
    marks.setModel(
      fightModel({
        phase: "active",
        showTeamCircles: true,
        hidden: new Set([1, 2]),
      }),
    );
    expect(views.views.get(1)?.root.alpha).toBe(HIDDEN_ALPHA);
    expect(views.views.get(1)?.root.visible).toBe(true);
    expect(views.views.get(2)?.root.visible).toBe(false);
    expect(marks.circleOf(2)).toBeUndefined();
    // Al volver a ser visibles se restauran.
    marks.setModel(fightModel({ phase: "active", showTeamCircles: true }));
    expect(views.views.get(1)?.root.alpha).toBe(1);
    expect(views.views.get(2)?.root.visible).toBe(true);

    // Fin de la pelea: nada.
    marks.setModel(null);
    expect(object2.children).toHaveLength(0);
    expect(overlay.children).toHaveLength(0);
  });
});

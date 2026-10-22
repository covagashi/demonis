/**
 * Datos de prueba de la escena de pelea (sprint 18, T4): un `WorldFightModel` mínimo y vistas de
 * actor falsas (solo lo que leen marcas, números y burbujas: raíz, cabeza y escala).
 */

import { Container } from "pixi.js";

import type { ActorView } from "../../src/actors/ActorView";
import type { FighterViews } from "../../src/fight/TeamMarks";
import type { WorldFightModel } from "../../src/types";

export function fightModel(
  overrides: Partial<WorldFightModel> = {},
): WorldFightModel {
  return {
    teams: new Map([
      [1, 0],
      [2, 1],
    ]),
    ready: new Set(),
    hidden: new Set(),
    showTeamCircles: false,
    creatures: false,
    fightKey: "f1",
    phase: "placement",
    playedId: 1,
    playedTeam: 0,
    sources: new Map(),
    lastSeq: 0,
    fx: [],
    ...overrides,
  };
}

export interface FakeViews extends FighterViews {
  views: Map<number, ActorView>;
}

/** Vistas falsas en `(x, y)` con `zIndex` y la cabeza a 60 px. */
export function fakeViews(
  list: Array<{ id: number; x: number; y: number; z: number }>,
): FakeViews {
  const views = new Map<number, ActorView>();
  for (const v of list) {
    const root = new Container();
    root.position.set(v.x, v.y);
    root.zIndex = v.z;
    views.set(v.id, {
      root,
      labelTop: () => -60,
      look: { scaleY: 100 },
    } as unknown as ActorView);
  }
  return { views, view: (id) => views.get(id) };
}

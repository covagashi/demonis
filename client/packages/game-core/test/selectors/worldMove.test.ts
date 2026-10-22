import { describe, expect, it } from "vitest";

import { diffWorld } from "../../src/selectors/world";
import type { WorldActorModel, WorldModel } from "../../src/world/types";

const look = {
  gfxId: 80,
  scaleX: 100,
  scaleY: 100,
  colors: [null, null, null],
  accessories: [null, null, null, null, null],
  mount: null,
  noFlip: false,
} as const;

function actor(over: Partial<WorldActorModel> = {}): WorldActorModel {
  return {
    id: 38,
    cell: 400,
    dir: 1,
    look,
    followers: [],
    anim: null,
    movement: null,
    label: null,
    addedSeq: 1,
    ...over,
  };
}

function world(a: WorldActorModel): WorldModel {
  return {
    sessionId: "h1",
    map: null,
    actors: new Map([[a.id, a]]),
    fight: null,
  };
}

const movement = {
  gaId: 1,
  cells: [400, 414],
  startedAt: 10,
  mode: "walk" as const,
  mounted: false,
  timeline: { steps: [], totalMs: 0 },
};

describe("diffWorld (sprint 14)", () => {
  it("diffWorld: a new movement emits actor.changed then actor.moved", () => {
    const before = actor();
    const after = actor({ cell: 414, movement });
    expect(diffWorld(world(before), world(after))).toEqual([
      { kind: "actor.changed", actor: after },
      { kind: "actor.moved", id: 38, movement },
    ]);
  });

  it("diffWorld: a forced animation emits actor.changed then actor.anim", () => {
    const before = actor();
    const anim = { name: "anim2", loop: true, until: 900 };
    const after = actor({ anim });
    expect(diffWorld(world(before), world(after))).toEqual([
      { kind: "actor.changed", actor: after },
      { kind: "actor.anim", id: 38, anim },
    ]);
    // Misma animación en otro objeto: solo `changed`.
    const same = actor({ anim: { ...anim }, dir: 3 });
    expect(diffWorld(world(after), world(same))).toEqual([
      { kind: "actor.changed", actor: same },
    ]);
  });
});

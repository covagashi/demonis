import { describe, expect, it } from "vitest";
import type { Actor } from "../../src/actors/types";
import { diffWorld, selectWorldModel } from "../../src/selectors/world";
import {
  newFxCommands,
  selectWorldFight,
} from "../../src/selectors/worldFight";
import { createInitialState } from "../../src/state/initial";
import type { SessionState } from "../../src/state/types";
import type { WorldFightModel } from "../../src/world/types";
import { makeFight, makeFighter } from "../helpers";

function actor(id: number, wire: Record<string, unknown>): Actor {
  return {
    id,
    cell: 100 + id,
    dir: 1,
    kind: wire.type,
    wire,
    addedSeq: id,
    movement: null,
    anim: null,
  } as unknown as Actor;
}

function fightState(): SessionState {
  const base = createInitialState("s18");
  return {
    ...base,
    actors: new Map([
      [1, actor(1, { type: "fighterPlayer", classId: 8 })],
      [-2, actor(-2, { type: "fighterMonster", templateId: 58 })],
      [-3, actor(-3, { type: "fighterMonster", templateId: 31 })],
    ]),
    fight: makeFight({
      fightKey: "s18:10000:1",
      phase: "placement",
      fighters: new Map([
        [1, makeFighter(1, { team: 0, ready: true })],
        [-2, makeFighter(-2, { team: 1, kind: "monster" })],
        [
          -3,
          makeFighter(-3, {
            team: 1,
            kind: "monster",
            summonedBy: -2,
            hidden: true,
          }),
        ],
      ]),
    }),
  };
}

describe("selectWorldFight (sprint 18 T1)", () => {
  it("builds teams, ready, hidden and creature sources", () => {
    const fight = selectWorldFight(fightState());
    expect(fight).not.toBeNull();
    expect([...(fight?.teams ?? [])]).toEqual([
      [1, 0],
      [-2, 1],
      [-3, 1],
    ]);
    expect([...(fight?.ready ?? [])]).toEqual([1]);
    expect([...(fight?.hidden ?? [])]).toEqual([-3]);
    expect(fight?.showTeamCircles).toBe(false);
    expect(fight?.creatures).toBe(false);
    expect(fight?.sources.get(1)).toEqual({ kind: "character", classId: 8 });
    expect(fight?.sources.get(-2)).toEqual({ kind: "monster", templateId: 58 });
    expect(fight?.sources.get(-3)).toEqual({ kind: "none" });
    expect(fight?.fx).toEqual([]);
  });

  it("is referentially stable and keeps equal maps across fight changes", () => {
    const state = fightState();
    const a = selectWorldFight(state);
    expect(selectWorldFight(state)).toBe(a);
    // Otra `FightState` con el mismo contenido de escena: mismo modelo.
    const same = { ...state, fight: { ...(state.fight ?? makeFight()) } };
    expect(selectWorldFight(same)).toBe(a);
    // Pasa a `active`: modelo nuevo, mismos `Map` de equipos y orígenes.
    const active = {
      ...state,
      fight: { ...(state.fight ?? makeFight()), phase: "active" as const },
    };
    const b = selectWorldFight(active);
    expect(b).not.toBe(a);
    expect(b?.teams).toBe(a?.teams);
    expect(b?.sources).toBe(a?.sources);
    expect(b?.showTeamCircles).toBe(true);
    expect(b?.ready.size).toBe(0);
  });

  it("creatures option changes the scene", () => {
    const state = fightState();
    const off = selectWorldModel(state);
    const on = selectWorldModel(state, undefined, { creatures: true });
    expect(on.fight?.creatures).toBe(true);
    expect(diffWorld(off, on)).toEqual([
      { kind: "fight.model", fight: on.fight },
    ]);
  });
});

describe("diffWorld fight (sprint 18 T1)", () => {
  it("emits fight.model on start and end, nothing when unchanged", () => {
    const state = fightState();
    const out = selectWorldModel({ ...state, fight: null });
    const inFight = selectWorldModel(state);
    expect(diffWorld(out, inFight)).toEqual([
      { kind: "fight.model", fight: inFight.fight },
    ]);
    expect(diffWorld(inFight, selectWorldModel(state))).toEqual([]);
    expect(diffWorld(inFight, out)).toEqual([
      { kind: "fight.model", fight: null },
    ]);
  });

  it("a new session gets fight.model after map.replaced and no fx (V2)", () => {
    const state = fightState();
    const a = selectWorldModel({ ...state, fight: null });
    // Sin lang no hay actores en el modelo: detrás del `map.replaced` solo va la pelea.
    const b = selectWorldModel({ ...state, sessionId: "other" });
    expect(diffWorld(a, b).map((d) => d.kind)).toEqual([
      "map.replaced",
      "fight.model",
    ]);
  });
});

describe("newFxCommands (sprint 18 T1)", () => {
  const base = selectWorldFight(fightState()) as WorldFightModel;
  const hit = { kind: "remove", actorId: -2 } as const;
  const pts = {
    kind: "points",
    actorId: 1,
    text: " -12",
    style: "damage",
  } as const;
  const withFx = (
    fightKey: string,
    lastSeq: number,
    fx: WorldFightModel["fx"],
  ): WorldFightModel => ({ ...base, fightKey, lastSeq, fx });

  it("only commands after the previous lastSeq of the same fight", () => {
    const prev = withFx("k", 3, [{ seq: 2, commands: [hit] }]);
    const next = withFx("k", 5, [
      { seq: 2, commands: [hit] },
      { seq: 4, commands: [pts] },
      { seq: 5, commands: [hit] },
    ]);
    expect(newFxCommands(prev, next)).toEqual({
      fromSeq: 4,
      commands: [pts, hit],
    });
    expect(newFxCommands(next, next)).toBeNull();
  });

  it("another fight or no previous fight takes every batch", () => {
    const next = withFx("k2", 2, [{ seq: 1, commands: [pts] }]);
    expect(newFxCommands(withFx("k1", 9, []), next)).toEqual({
      fromSeq: 1,
      commands: [pts],
    });
    expect(newFxCommands(null, next)?.commands).toEqual([pts]);
  });
});

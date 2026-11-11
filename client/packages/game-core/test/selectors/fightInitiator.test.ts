import { describe, expect, it } from "vitest";

import { selectIsFightInitiator } from "../../src/selectors/fight";
import type { FighterState } from "../../src/state/fight";
import type { SessionState } from "../../src/state/types";
import { makeFight, makeFighter } from "../helpers";
import { enterWorld, OWN_ID } from "../movement/harness";

function stateWith(
  fighters: FighterState[],
  over: { spectator?: boolean } = {},
): SessionState {
  const base = enterWorld().session.getState();
  return {
    ...base,
    fight: makeFight({
      phase: "active",
      spectator: over.spectator ?? false,
      fighters: new Map(fighters.map((f) => [f.id, f])),
    }),
  };
}

describe("selectIsFightInitiator (sprint 53, H74)", () => {
  it("is true for the first player of the own team", () => {
    const state = stateWith([
      makeFighter(OWN_ID, { team: 0 }),
      makeFighter(39, { team: 0 }),
      makeFighter(-1, { team: 1, kind: "monster" }),
    ]);
    expect(selectIsFightInitiator(state)).toBe(true);
  });

  it("is false for a teammate who joined later, a spectator and outside a fight", () => {
    const joined = stateWith([
      makeFighter(39, { team: 0 }),
      makeFighter(OWN_ID, { team: 0 }),
    ]);
    expect(selectIsFightInitiator(joined)).toBe(false);
    const spectator = stateWith([makeFighter(OWN_ID, { team: 0 })], {
      spectator: true,
    });
    expect(selectIsFightInitiator(spectator)).toBe(false);
    expect(selectIsFightInitiator(enterWorld().session.getState())).toBe(false);
  });

  it("looks only at the own team", () => {
    const state = stateWith([
      makeFighter(50, { team: 0 }),
      makeFighter(OWN_ID, { team: 1 }),
    ]);
    expect(selectIsFightInitiator(state)).toBe(true);
  });
});

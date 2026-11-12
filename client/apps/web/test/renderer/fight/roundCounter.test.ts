import { afterEach, describe, expect, it } from "vitest";

import {
  observeRound,
  resetRounds,
} from "../../../src/renderer/fight/roundCounter";

afterEach(resetRounds);

const ORDER = [38, -1, -2] as const;
const at = (turnSerial: number, actorId: number, scene = "s|1") =>
  observeRound({
    scene,
    phase: "active",
    turnSerial,
    actorId,
    turnOrder: ORDER,
  });

describe("roundCounter (sprint 54, T7)", () => {
  it("counts a round each time the turn goes back to an earlier fighter", () => {
    observeRound({
      scene: "s|1",
      phase: "placement",
      turnSerial: 0,
      actorId: null,
      turnOrder: [],
    });
    expect(at(1, 38)).toBe(1);
    expect(at(2, -1)).toBe(1);
    expect(at(3, -2)).toBe(1);
    expect(at(4, 38)).toBe(2);
    // Mismo turno otra vez (otro render): no cuenta.
    expect(at(4, 38)).toBe(2);
    expect(at(5, -1)).toBe(2);
  });

  it("skipped turns (inactive hero) add the full laps", () => {
    expect(at(1, 38)).toBe(1);
    // Del turno 1 al 8 con 3 luchadores: dos vueltas enteras y vuelve a -1.
    expect(at(8, -1)).toBe(3);
  });

  it("a fight seen from the middle has no known round", () => {
    expect(at(7, -2, "s|2")).toBeNull();
    expect(at(8, 38, "s|2")).toBeNull();
  });
});

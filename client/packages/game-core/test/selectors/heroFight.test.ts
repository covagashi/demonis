/**
 * Vista de pelea por sesión para el modo Héroes (sprint 20, T1). Los paquetes se construyen a
 * mano con los tipos de `@dc/protocol`, como en `test/fight/reducer.test.ts`.
 */

import type { PacketOf, ServerPacket } from "@dc/protocol";
import { describe, expect, it } from "vitest";
import { reduce } from "../../src/reduce";
import { selectHeroFightView } from "../../src/selectors/heroFight";
import type { SessionState } from "../../src/state/types";
import { add, fighterMonster, fighterPlayer, gm } from "../actors/wires";
import { enterWorld, OWN_ID } from "../movement/harness";

const T0 = 5000;

function run(
  state: SessionState,
  now: number,
  ...packets: ServerPacket[]
): SessionState {
  let s = state;
  for (const p of packets) s = reduce(s, p, now);
  return s;
}

const join = (spectator = false): PacketOf<"fight.join"> => ({
  kind: "fight.join",
  state: 2,
  canCancel: true,
  duel: false,
  spectator,
  placementMs: 30000,
  fightType: 0,
});

const gts = (id: number): PacketOf<"fight.turnStart"> => ({
  kind: "fight.turnStart",
  id,
  durationMs: 30000,
  total: null,
  passive: false,
});

function placement(spectator = false): SessionState {
  return run(
    enterWorld().session.getState(),
    T0,
    join(spectator),
    gm(
      add(fighterPlayer({ id: OWN_ID, cell: 28, team: 0, lp: 100, ap: 6 })),
      add(fighterMonster({ id: -1, cell: 100, team: 1, lp: 300, ap: 5 })),
    ),
  );
}

describe("selectHeroFightView", () => {
  it("selectHeroFightView: null outside fight", () => {
    const world = enterWorld().session.getState();
    expect(selectHeroFightView(world)).toBeNull();
    const left = run(placement(), T0 + 1, { kind: "fight.leave" });
    expect(left.fight).toBeNull();
    expect(selectHeroFightView(left)).toBeNull();
  });

  it("selectHeroFightView: counts every GTS", () => {
    let s = placement();
    const placed = selectHeroFightView(s);
    expect(placed).toEqual({
      fightKey: s.fight?.fightKey,
      phase: "placement",
      actorId: null,
      turnSerial: 0,
      ownFighterId: OWN_ID,
      controlledId: null,
      spectator: false,
    });
    // Sin cambios en la pelea, la misma vista.
    expect(selectHeroFightView({ ...s })).toBe(placed);

    s = run(
      s,
      T0 + 10,
      { kind: "fight.start" },
      { kind: "fight.turnList", ids: [OWN_ID, -1] },
      gts(OWN_ID),
    );
    expect(selectHeroFightView(s)).toMatchObject({
      phase: "active",
      actorId: OWN_ID,
      turnSerial: 1,
    });

    // GTF deja el turno cerrado sin tocar el serial.
    s = run(s, T0 + 20, { kind: "fight.turnEnd", id: OWN_ID });
    expect(selectHeroFightView(s)).toMatchObject({
      actorId: null,
      turnSerial: 1,
    });

    // El mismo actor otra vez (el monstruo murió o pasó): el serial sube igual.
    s = run(s, T0 + 30, gts(OWN_ID));
    expect(selectHeroFightView(s)).toMatchObject({
      actorId: OWN_ID,
      turnSerial: 2,
    });
    s = run(s, T0 + 40, gts(-1), gts(-1));
    expect(selectHeroFightView(s)).toMatchObject({
      actorId: -1,
      turnSerial: 4,
    });

    // AI con otro id: controlledId; espectador: spectator.
    s = run(s, T0 + 50, { kind: "account.playedId", id: 50, source: "AI" });
    expect(selectHeroFightView(s)?.controlledId).toBe(50);
    expect(selectHeroFightView(placement(true))?.spectator).toBe(true);
  });
});

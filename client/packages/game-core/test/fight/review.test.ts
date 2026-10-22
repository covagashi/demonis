/**
 * Ronda 1 de corrección de T5 (sprint 17): hallazgos de la revisión y huecos de cobertura, con
 * líneas reales por `parseServer` siempre que el formato lo permite.
 */

import { DEFAULT_PARSE_CONTEXT, parseServer } from "@dc/protocol";
import { describe, expect, it } from "vitest";
import { fighterKindOf } from "../../src/fight/reducer";
import { reduce } from "../../src/reduce";
import { cellToCode } from "../../src/rules";
import { FIGHT_DIE_ANIM_MS } from "../../src/state/fight";
import type { SessionState } from "../../src/state/types";
import {
  add,
  alter,
  fighterCollector,
  fighterMonster,
  fighterPlayer,
  gm,
} from "../actors/wires";
import { enterWorld, OWN_ID, playerGm } from "../movement/harness";

const T0 = 5000;
const FCTX = { ...DEFAULT_PARSE_CONTEXT, fighting: true };
const GDM = {
  kind: "map.data",
  mapId: 10000,
  date: "0802221745",
  key: "",
} as const;

const world = (): SessionState => enterWorld().session.getState();

function line(s: SessionState, raw: string, now = T0): SessionState {
  return reduce(s, parseServer(raw, FCTX), now);
}

const fighter = (s: SessionState, id: number) => s.fight?.fighters.get(id);

function started(): SessionState {
  let s = world();
  s = line(s, "GJK2|0|1|0|30000|4");
  s = reduce(
    s,
    gm(
      add(
        fighterPlayer({ id: OWN_ID, cell: 28, team: 0, lp: 100, ap: 6, mp: 3 }),
      ),
      add(
        fighterMonster({ id: -1, cell: 100, team: 1, lp: 300, ap: 5, mp: 2 }),
      ),
    ),
    T0,
  );
  s = reduce(s, { kind: "fight.start" }, T0);
  s = reduce(s, { kind: "fight.turnList", ids: [OWN_ID, -1] }, T0);
  return s;
}

describe("T5 review round 1", () => {
  it("fight: GV then same-map GDM leaves actors empty", () => {
    let s = started();
    expect(s.actors.size).toBeGreaterThan(0);
    s = reduce(s, { kind: "fight.leave" }, T0);
    expect(s.actors.size).toBe(0);
    s = reduce(s, GDM, T0);
    expect(s.actors.size).toBe(0);
  });

  it("fight: GM add of a known fighter keeps ready states summonedBy carriedBy hpMax", () => {
    let s = started();
    s = reduce(s, { kind: "fight.ready", id: -1, ready: true }, T0);
    s = reduce(
      s,
      {
        kind: "move.action",
        gaId: null,
        type: 950,
        actorId: -1,
        params: "-1,7,1",
      },
      T0,
    );
    s = reduce(
      s,
      {
        kind: "fight.turnStats",
        entries: [
          {
            id: OWN_ID,
            dead: false,
            hp: 90,
            ap: 6,
            mp: 3,
            cell: 28,
            hpMax: 100,
          },
          { id: -1, dead: false, hp: 250, ap: 5, mp: 2, cell: 100, hpMax: 300 },
        ],
      },
      T0,
    );
    // Llevado por el monstruo e invocado por el jugador.
    s = line(s, `GA;50;-1;${OWN_ID}`);
    s = line(
      s,
      "GA;180;38;+60;1;0;-5;1,1;-2;1563^100;2;-1;-1;-1;0,0,0,0;30;4;3;5;5;5;5;5;3;3;0",
    );
    const before = fighter(s, OWN_ID);
    expect(before?.carriedBy).toBe(-1);
    s = reduce(
      s,
      gm(alter(fighterPlayer({ id: OWN_ID, cell: 100, team: 0, lp: 90 }))),
      T0,
    );
    expect(fighter(s, OWN_ID)).toMatchObject({
      carriedBy: -1,
      hpMax: 100,
      hp: 90,
    });
    s = reduce(
      s,
      gm(add(fighterMonster({ id: -1, cell: 100, team: 1, lp: 250 }))),
      T0,
    );
    expect(fighter(s, -1)).toMatchObject({
      ready: true,
      hpMax: 300,
      hp: 250,
    });
    expect([...(fighter(s, -1)?.states ?? [])]).toEqual([7]);
    const summoned = [...(s.fight?.fighters.values() ?? [])].find(
      (f) => f.summonedBy !== null,
    );
    if (summoned !== undefined) {
      const id = summoned.id;
      s = reduce(
        s,
        gm(add(fighterMonster({ id, cell: summoned.cell, team: 0 }))),
        T0,
      );
      expect(fighter(s, id)?.summonedBy).toBe(OWN_ID);
    }
  });

  it("fight: summon GA;181 real line sets summonedBy, resurrection keeps it", () => {
    let s = started();
    const mon =
      "60;1;0;-5;31;-2;1563^100;2;-1;-1;-1;0,0,0,0;30;4;3;5;5;5;5;5;3;3;0";
    s = line(s, `GA;181;${OWN_ID};+${mon}`);
    expect(fighter(s, -5)).toMatchObject({
      summonedBy: OWN_ID,
      team: 0,
      cell: 60,
      hp: 30,
    });
    // Resurrección (Effect.java:2509-2513): el actor es el propio resucitado.
    s = line(s, "GA;103;-5;-5");
    expect(fighter(s, -5)?.dead).toBe(true);
    s = line(s, `GA;181;-5;+${mon}`);
    expect(fighter(s, -5)).toMatchObject({ dead: false, summonedBy: OWN_ID });
  });

  it("fight: moving a carrier drags the carried; moving the carried breaks the link", () => {
    const MOVE = `a${cellToCode(28)}cbwdbK`;
    let s = line(started(), `GA;50;${OWN_ID};-1`);
    expect(fighter(s, -1)).toMatchObject({ carriedBy: OWN_ID, cell: 28 });
    s = line(s, `GA7;1;${OWN_ID};${MOVE}`);
    expect(fighter(s, OWN_ID)?.cell).toBe(100);
    expect(fighter(s, -1)).toMatchObject({ carriedBy: OWN_ID, cell: 100 });
    expect(s.actors.get(-1)?.cell).toBe(100);
    // Mover al llevado rompe el vínculo.
    s = line(started(), `GA;50;${OWN_ID};-1`);
    s = line(s, `GA8;1;-1;${MOVE}`);
    expect(fighter(s, -1)?.carriedBy).toBeNull();
  });

  it("fight: GTM that kills a carrier frees the carried and drops it from turnOrder", () => {
    let s = started();
    s = line(s, `GA;50;-1;${OWN_ID}`);
    s = line(s, `GTM|${OWN_ID};0;100;6;3;100;;100|-1;1`);
    expect(fighter(s, -1)?.dead).toBe(true);
    expect(fighter(s, OWN_ID)?.carriedBy).toBeNull();
    expect(s.fight?.turnOrder).toEqual([OWN_ID]);
  });

  it("fight: fighterKindOf for prism, double and collector", () => {
    expect(
      fighterKindOf(
        fighterMonster({
          id: -9,
          gfx: {
            ...fighterMonster({ id: 1 }).gfx,
            main: { gfxId: 8101, scaleX: 100, scaleY: 100 },
          },
        }),
      ),
    ).toBe("prism");
    expect(fighterKindOf(fighterPlayer({ id: -3 }))).toBe("double");
    expect(fighterKindOf(fighterPlayer({ id: 3 }))).toBe("player");
    expect(fighterKindOf(fighterCollector({ id: -5 }))).toBe("collector");
    let s = started();
    s = reduce(s, gm(add(fighterCollector({ id: -5, cell: 70 }))), T0);
    expect(fighter(s, -5)).toMatchObject({ kind: "collector", hpMax: null });
  });

  it("fight: AB AI Aa in real order clears controlledId and controlledInfo", () => {
    let s = started();
    s = line(s, "AB50|Esclavo|12|3|0|31|ffebcd|-1|1a2b|2a,3b~2~1");
    s = line(s, "AI50");
    expect(s.fight?.controlledId).toBe(50);
    expect(s.fight?.controlledInfo?.id).toBe(50);
    s = line(s, `AB${OWN_ID}|Dcuno|12|8|0|80|ffebcd|-1|1a2b|2a,3b~2~1`);
    s = line(s, `AI${OWN_ID}`);
    s = line(s, `Aa${OWN_ID}`);
    expect(s.fight?.controlledId).toBeNull();
    expect(s.fight?.controlledInfo).toBeNull();
  });

  it("fight: real GA 4 5 11 50 51 52 200 and GA;0 lines", () => {
    let s = started();
    s = line(s, "GA;4;-1;-1,120");
    expect(fighter(s, -1)?.cell).toBe(120);
    expect(s.actors.get(-1)?.cell).toBe(120);
    expect(s.actors.get(-1)?.movement).toBeNull();
    s = line(s, "GA;5;-1;-1,121");
    expect(fighter(s, -1)?.cell).toBe(121);
    s = line(s, "GA;11;-1;-1,5");
    expect(fighter(s, -1)?.dir).toBe(5);
    expect(s.actors.get(-1)?.dir).toBe(5);
    s = line(s, `GA;50;-1;${OWN_ID}`);
    expect(fighter(s, OWN_ID)).toMatchObject({ carriedBy: -1, cell: 121 });
    s = line(s, "GA;51;-1;140");
    expect(fighter(s, OWN_ID)).toMatchObject({ carriedBy: null, cell: 140 });
    s = line(s, `GA;50;-1;${OWN_ID}`);
    s = line(s, `GA;52;-1;${OWN_ID},150`);
    expect(fighter(s, OWN_ID)).toMatchObject({ carriedBy: null, cell: 150 });
    s = line(s, "GA;200;-1;210,3");
    expect(s.map?.objectFrames.get(210)).toBe(3);
    // `GA;0` solo cuenta mientras se transmite.
    const sent: SessionState = {
      ...s,
      pending: {
        ...s.pending,
        move: { ...s.pending.move, status: "transmitting" },
      },
    };
    expect(line(sent, "GA;0").pending.move).toMatchObject({
      status: "idle",
      lastResult: "rejected",
    });
    expect(line(s, "GA;0").pending.move.status).toBe(s.pending.move.status);
  });

  it("fight: real GA 103 sets die animation", () => {
    const s = line(started(), "GA;103;-1;-1", T0 + 10);
    expect(s.actors.get(-1)?.anim).toEqual({
      name: "die",
      loop: false,
      until: T0 + 10 + FIGHT_DIE_ANIM_MS,
    });
  });

  it("fight: real GIE Gd GdOK GdKO and GDC lines", () => {
    let s = started();
    s = line(s, "GIE111;38;2;;;;1;143;38");
    expect(s.fight?.effects).toHaveLength(1);
    expect(s.fight?.effects[0]).toMatchObject({
      effectId: 111,
      targetId: 38,
      turns: 1,
      spellId: 143,
    });
    s = line(s, "Gd2;0;;15;0;15;0;");
    expect(s.fight?.challenges).toHaveLength(1);
    expect(s.fight?.challenges[0]).toMatchObject({
      type: 2,
      status: "running",
    });
    s = line(s, "GdOK2");
    expect(s.fight?.challenges[0]?.status).toBe("ok");
    s = line(s, "GdKO7;50%;1");
    expect(s.fight?.challenges.find((c) => c.type === 7)?.status).toBe("ko");
    s = line(s, "GDC199;Haaaaaaaaa3005;|201;Haaaaaaaaa3005;");
    expect(s.fight?.cellOverrides.size).toBe(2);
    s = line(s, "GDC199|201");
    expect(s.fight?.cellOverrides.size).toBe(0);
  });

  it("session: GJK then fight-format GM parses as fight, normal GM after GE and GDM", () => {
    const w = enterWorld();
    w.emit("GJK2|0|1|0|30000|4");
    expect(w.session.getState().fight).not.toBeNull();
    w.emit(
      "GM|+200;1;0;12345;Dcuno;8;80^100;0;12;0,0,0,12357;ff8800;-1;3a2b1c;1f4,,,,;150;6;3;0;5;-5;10;0;2;3;0;;",
    );
    expect(w.session.getState().fight?.fighters.get(12345)).toMatchObject({
      team: 0,
      hp: 150,
      ap: 6,
    });
    w.emit(
      "GE52130;20|-1|0|2;12345;Dcuno;12;0;0;0;5000;5132;6000;132;;286~2,8063~1~3;54|0;-1;31;2;0;1;0;0;0;;;;|",
    );
    expect(w.session.getState().fight?.phase).toBe("ended");
    w.emit("GDM|10000|0802221745|");
    const after = w.session.getState();
    expect(after.fight).toBeNull();
    expect(after.actors.size).toBe(0);
    w.emit(playerGm(77, 314));
    const post = w.session.getState();
    expect(post.fight).toBeNull();
    expect(post.actors.get(77)?.kind).toBe("player");
  });
});

describe("T6 review round 1 (action side)", () => {
  it("fight: GA 104 of the played fighter closes a transmitting move", () => {
    const s0 = started();
    const s: SessionState = {
      ...s0,
      pending: {
        ...s0.pending,
        move: { ...s0.pending.move, status: "transmitting", transmittedAt: T0 },
      },
    };
    expect(line(s, "GA7;104;38;").pending.move.status).toBe("idle");
    // El de otro luchador no toca el estado propio.
    expect(line(s, "GA7;104;-1;").pending.move.status).toBe("transmitting");
  });

  it("fight: GV after GE does not re-arm GC1", () => {
    let s = started();
    s = {
      ...s,
      fight: s.fight === null ? null : { ...s.fight, phase: "ended" },
    };
    s = reduce(s, { kind: "fight.leave" }, T0);
    expect(s.pending.fight.gameCreateDue).toBe(false);
  });
});

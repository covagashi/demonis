/**
 * Máquina de pelea (sprint 17, T5). Los paquetes se construyen a mano con los tipos de
 * `@dc/protocol` (los parsers son de T2) y las acciones `GA` pasan por `applyFightAction` con la
 * acción ya construida (`parseFightAction` es de T2).
 */

import type {
  FightAction,
  FightEndPacket,
  PacketOf,
  ServerPacket,
} from "@dc/protocol";
import { DEFAULT_PARSE_CONTEXT, parseServer } from "@dc/protocol";
import { describe, expect, it } from "vitest";
import { applyFightAction } from "../../src/fight/actions";
import { reduceFightPacket } from "../../src/fight/reducer";
import { reduce } from "../../src/reduce";
import { cellToCode } from "../../src/rules";
import { FIGHT_DIE_ANIM_MS, FIGHT_EVENTS_MAX } from "../../src/state/fight";
import type { SessionState } from "../../src/state/types";
import {
  add,
  alter,
  fighterMonster,
  fighterPlayer,
  gm,
  remove,
} from "../actors/wires";
import { enterWorld, OWN_ID } from "../movement/harness";

const T0 = 5000;

const world = (): SessionState => enterWorld().session.getState();

const join = (state = 2, over: Partial<PacketOf<"fight.join">> = {}) =>
  ({
    kind: "fight.join",
    state,
    canCancel: true,
    duel: false,
    spectator: false,
    placementMs: 30000,
    fightType: 0,
    ...over,
  }) satisfies PacketOf<"fight.join">;

function run(
  state: SessionState,
  now: number,
  ...packets: ServerPacket[]
): SessionState {
  let s = state;
  for (const p of packets) s = reduce(s, p, now);
  return s;
}

/** Pelea en colocación con el personaje (equipo 0, celda 28) y un monstruo (equipo 1, celda 100). */
function inFight(): SessionState {
  return run(
    world(),
    T0,
    join(2),
    gm(
      add(
        fighterPlayer({ id: OWN_ID, cell: 28, team: 0, lp: 100, ap: 6, mp: 3 }),
      ),
      add(
        fighterMonster({ id: -1, cell: 100, team: 1, lp: 300, ap: 5, mp: 2 }),
      ),
    ),
  );
}

function started(): SessionState {
  return run(
    inFight(),
    T0,
    { kind: "fight.start" },
    { kind: "fight.turnList", ids: [OWN_ID, -1] },
    {
      kind: "fight.turnStart",
      id: OWN_ID,
      durationMs: 30000,
      total: 1,
      passive: false,
    },
  );
}

function movePacket(
  type: number,
  actorId: number | null,
  params: string,
  gaId: number | null = null,
): PacketOf<"move.action"> {
  return { kind: "move.action", gaId, type, actorId, params };
}

function act(
  state: SessionState,
  type: number,
  actorId: number | null,
  params: string,
  action: FightAction,
  gaId: number | null = null,
  now = T0,
  nested = reduce,
): SessionState {
  return applyFightAction(
    state,
    movePacket(type, actorId, params, gaId),
    action,
    now,
    nested,
  );
}

const fighter = (s: SessionState, id: number) => s.fight?.fighters.get(id);

describe("fight machine", () => {
  it("fight: GJK clears actors and sets fighting context", () => {
    const before = world();
    expect(before.actors.size).toBeGreaterThan(0);
    const seeded: SessionState = {
      ...before,
      pending: {
        ...before.pending,
        acks: [{ gaId: 3, dueAt: 9, kind: "move" }],
        move: { ...before.pending.move, status: "moving", gaId: 3 },
      },
    };
    const s = reduce(seeded, join(2), T0);
    expect(s.actors.size).toBe(0);
    expect(s.fight).not.toBeNull();
    expect(s.fight).toMatchObject({
      fightKey: "h1:10000:1",
      phase: "placement",
      type: 0,
      duel: false,
      spectator: false,
      canCancel: true,
      placementEndsAt: T0 + 30000,
      myTeam: null,
    });
    expect(s.pending.acks).toEqual([]);
    expect(s.pending.move).toMatchObject({ status: "idle", gaId: null });
    expect(s.pending.fight).toEqual({
      passQueued: false,
      castOpenSince: null,
      gameCreateDue: false,
      lastReadyAt: null,
      fightCount: 1,
    });
    const again = reduce(s, join(2, { placementMs: 0 }), T0 + 1);
    expect(again.fight?.fightKey).toBe("h1:10000:2");
    expect(again.fight?.placementEndsAt).toBeNull();
  });

  it("fight: GJK 3 rejoins as active", () => {
    const s = reduce(world(), join(3, { spectator: true }), T0);
    expect(s.fight).toMatchObject({ phase: "active", spectator: true });
  });

  it("fight: GP sets my team and places", () => {
    const s = reduce(
      reduce(world(), join(2), T0),
      {
        kind: "fight.places",
        teams: [
          [1, 2],
          [3, 4],
        ],
        myTeam: 1,
      },
      T0,
    );
    expect(s.fight?.myTeam).toBe(1);
    expect(s.fight?.placementCells).toEqual([
      [1, 2],
      [3, 4],
    ]);
    const odd = reduce(
      s,
      { kind: "fight.places", teams: [[], []], myTeam: 7 },
      T0,
    );
    expect(odd.fight?.myTeam).toBeNull();
  });

  it("fight: GM fighter adds actor and fighter", () => {
    const s = inFight();
    expect(s.actors.get(-1)).toMatchObject({
      cell: 100,
      kind: "fighterMonster",
    });
    expect(fighter(s, OWN_ID)).toMatchObject({
      team: 0,
      cell: 28,
      hp: 100,
      hpMax: null,
      ap: 6,
      mp: 3,
      kind: "player",
      dead: false,
      hidden: false,
      ready: false,
      summonedBy: null,
      carriedBy: null,
    });
    expect(fighter(s, -1)).toMatchObject({ team: 1, kind: "monster", hp: 300 });
    // Equipo fuera de 0 y 1: no entra en `fighters`.
    const odd = reduce(
      s,
      gm(add(fighterMonster({ id: -9, cell: 50, team: 2 }))),
      T0,
    );
    expect(odd.fight?.fighters.has(-9)).toBe(false);
    // Prisma, doble y recaudador.
    const kinds = reduceFightPacket(
      s,
      { kind: "fight.ready", ready: true, id: -1 },
      T0,
    );
    expect(fighter(kinds, -1)?.ready).toBe(true);
    // Una re-creación conserva `ready`; una baja quita al luchador.
    const re = reduce(
      kinds,
      gm(alter(fighterMonster({ id: -1, cell: 101, team: 1, lp: 250 }))),
      T0,
    );
    expect(fighter(re, -1)).toMatchObject({ ready: true, cell: 101, hp: 250 });
    const gone = reduce(re, gm(remove(-1)), T0);
    expect(gone.fight?.fighters.has(-1)).toBe(false);
    expect(gone.actors.has(-1)).toBe(false);
  });

  it("fight: GIC moves fighters", () => {
    const s = reduce(
      inFight(),
      {
        kind: "fight.positions",
        entries: [
          { id: OWN_ID, cell: 45 },
          { id: -1, cell: 120 },
        ],
      },
      T0,
    );
    expect(fighter(s, OWN_ID)?.cell).toBe(45);
    expect(s.actors.get(OWN_ID)?.cell).toBe(45);
    expect(fighter(s, -1)?.cell).toBe(120);
    expect(s.actors.get(-1)?.cell).toBe(120);
  });

  it("fight: GS then GTL then GTS sets turn and serial", () => {
    let s = run(inFight(), T0, { kind: "fight.start" });
    expect(s.fight?.phase).toBe("active");
    s = run(s, T0, { kind: "fight.turnList", ids: [-1, OWN_ID] });
    expect(s.fight?.turnOrder).toEqual([-1, OWN_ID]);
    s = run(
      {
        ...s,
        pending: {
          ...s.pending,
          fight: { ...s.pending.fight, passQueued: true },
        },
      },
      T0 + 10,
      {
        kind: "fight.turnStart",
        id: -1,
        durationMs: 30000,
        total: 2,
        passive: false,
      },
    );
    expect(s.fight?.turn).toEqual({
      actorId: -1,
      total: 2,
      startedAt: T0 + 10,
      durationMs: 30000,
      passive: false,
    });
    expect(s.fight?.turnSerial).toBe(1);
    expect(s.pending.fight.passQueued).toBe(false);
    s = run(s, T0 + 20, { kind: "fight.turnEnd", id: -1 });
    expect(s.fight?.turn).toBeNull();
  });

  it("fight: GTS repeated actor still increments serial", () => {
    let s = started();
    expect(s.fight?.turnSerial).toBe(1);
    s = run(s, T0 + 5, { kind: "fight.turnEnd", id: OWN_ID });
    s = run(s, T0 + 6, {
      kind: "fight.turnStart",
      id: OWN_ID,
      durationMs: 30000,
      total: null,
      passive: false,
    });
    expect(s.fight?.turnSerial).toBe(2);
    expect(s.fight?.turn?.total).toBeNull();
    expect(
      s.fight?.events
        .filter((e) => "t" in e.action && e.action.t === "turnStart")
        .map((e) => e.action),
    ).toEqual([
      { t: "turnStart", id: OWN_ID, serial: 1 },
      { t: "turnStart", id: OWN_ID, serial: 2 },
    ]);
  });

  it("fight: GTM is authoritative and removes missing fighters", () => {
    let s = started();
    s = run(s, T0, gm(add(fighterMonster({ id: -2, cell: 130, team: 1 }))));
    expect(s.fight?.fighters.size).toBe(3);
    s = run(s, T0 + 1, {
      kind: "fight.turnStats",
      entries: [
        { id: OWN_ID, dead: false, hp: 80, ap: 5, mp: 2, cell: 30, hpMax: 120 },
        { id: -1, dead: true },
      ],
    });
    expect(fighter(s, OWN_ID)).toMatchObject({
      hp: 80,
      hpMax: 120,
      ap: 5,
      mp: 2,
      cell: 30,
      dead: false,
      hidden: false,
    });
    expect(s.actors.get(OWN_ID)?.cell).toBe(30);
    expect(fighter(s, -1)?.dead).toBe(true);
    expect(s.fight?.fighters.has(-2)).toBe(false);
    expect(s.actors.has(-2)).toBe(false);
    s = run(s, T0 + 2, {
      kind: "fight.turnStats",
      entries: [
        {
          id: OWN_ID,
          dead: false,
          hp: 80,
          ap: 6,
          mp: 3,
          cell: null,
          hpMax: 120,
        },
        { id: -1, dead: true },
      ],
    });
    expect(fighter(s, OWN_ID)).toMatchObject({ hidden: true, cell: 30, ap: 6 });
  });

  it("fight: lp ap mp deltas", () => {
    let s = started();
    s = run(s, T0, {
      kind: "fight.turnStats",
      entries: [
        { id: OWN_ID, dead: false, hp: 50, ap: 6, mp: 3, cell: 28, hpMax: 100 },
        { id: -1, dead: false, hp: 40, ap: 5, mp: 2, cell: 100, hpMax: 300 },
      ],
    });
    s = act(s, 100, -1, `${OWN_ID},-12,1`, {
      t: "lp",
      type: 100,
      targetId: OWN_ID,
      delta: -12,
      element: 1,
    });
    expect(fighter(s, OWN_ID)?.hp).toBe(38);
    s = act(s, 108, -1, `${OWN_ID},+80`, {
      t: "lp",
      type: 108,
      targetId: OWN_ID,
      delta: 80,
      element: null,
    });
    expect(fighter(s, OWN_ID)?.hp).toBe(100);
    s = act(s, 100, OWN_ID, "-1,-500", {
      t: "lp",
      type: 100,
      targetId: -1,
      delta: -500,
      element: null,
    });
    expect(fighter(s, -1)?.hp).toBe(0);
    s = act(s, 101, OWN_ID, `${OWN_ID},-2`, {
      t: "ap",
      type: 101,
      targetId: OWN_ID,
      delta: -2,
    });
    expect(fighter(s, OWN_ID)?.ap).toBe(4);
    s = act(s, 129, OWN_ID, `${OWN_ID},-1`, {
      t: "mp",
      type: 129,
      targetId: OWN_ID,
      delta: -1,
    });
    expect(fighter(s, OWN_ID)?.mp).toBe(2);
    // Un valor desconocido sigue siendo desconocido.
    const unknown = run(started(), T0, {
      kind: "fight.turnStats",
      entries: [
        { id: OWN_ID, dead: false, hp: 10, ap: 1, mp: 1, cell: 28, hpMax: 100 },
      ],
    });
    const nulled = {
      ...unknown,
      fight: unknown.fight && {
        ...unknown.fight,
        fighters: new Map(unknown.fight.fighters).set(OWN_ID, {
          ...(fighter(unknown, OWN_ID) as NonNullable<
            ReturnType<typeof fighter>
          >),
          ap: null,
        }),
      },
    };
    const after = act(nulled, 101, OWN_ID, `${OWN_ID},-2`, {
      t: "ap",
      type: 101,
      targetId: OWN_ID,
      delta: -2,
    });
    expect(fighter(after, OWN_ID)?.ap).toBeNull();
  });

  it("fight: real GA lines go through parseFightAction", () => {
    // Líneas reales por `parseServer` -> `reduce` (sin acciones construidas a mano), con
    // `fighting` en el contexto como hace la sesión en pelea (F1).
    const ctx = { ...DEFAULT_PARSE_CONTEXT, fighting: true };
    const line = (s: SessionState, raw: string) => {
      const p = parseServer(raw, ctx);
      expect(p.kind).toBe("move.action");
      return reduce(s, p, T0);
    };
    let s = run(started(), T0, {
      kind: "fight.turnStats",
      entries: [
        { id: OWN_ID, dead: false, hp: 50, ap: 6, mp: 3, cell: 28, hpMax: 100 },
        { id: -1, dead: false, hp: 40, ap: 5, mp: 2, cell: 100, hpMax: 300 },
      ],
    });
    s = line(s, `GA;100;-1;${OWN_ID},-12`);
    expect(fighter(s, OWN_ID)?.hp).toBe(38);
    s = line(s, `GA;101;${OWN_ID};${OWN_ID},-2`);
    expect(fighter(s, OWN_ID)?.ap).toBe(4);
    s = line(s, `GA;999;${OWN_ID};GDZ+100;3;5`);
    expect(s.fight?.zones.get(100)).toEqual({ size: 3, color: 5 });
  });

  it("fight: death and invisibility", () => {
    let s = started();
    // El monstruo lleva al jugador.
    s = act(s, 50, -1, `${OWN_ID}`, { t: "carry", carriedId: OWN_ID });
    expect(fighter(s, OWN_ID)).toMatchObject({ carriedBy: -1, cell: 100 });
    expect(s.actors.get(OWN_ID)?.cell).toBe(100);
    s = act(s, 103, -1, "-1", { t: "die", targetId: -1 }, null, T0 + 100);
    expect(fighter(s, -1)?.dead).toBe(true);
    expect(s.actors.get(-1)?.anim).toEqual({
      name: "die",
      loop: false,
      until: T0 + 100 + FIGHT_DIE_ANIM_MS,
    });
    expect(fighter(s, OWN_ID)).toMatchObject({ carriedBy: null, cell: 100 });
    s = act(s, 150, OWN_ID, `${OWN_ID},2`, {
      t: "invisible",
      targetId: OWN_ID,
      turns: 2,
    });
    expect(fighter(s, OWN_ID)).toMatchObject({ hidden: true, cell: 100 });
    s = act(s, 150, OWN_ID, `${OWN_ID},0`, {
      t: "invisible",
      targetId: OWN_ID,
      turns: 0,
    });
    expect(fighter(s, OWN_ID)?.hidden).toBe(false);
    s = act(s, 950, OWN_ID, `${OWN_ID},7,1`, {
      t: "state",
      targetId: OWN_ID,
      stateId: 7,
      on: true,
    });
    expect([...(fighter(s, OWN_ID)?.states ?? [])]).toEqual([7]);
    s = act(s, 950, OWN_ID, `${OWN_ID},7,0`, {
      t: "state",
      targetId: OWN_ID,
      stateId: 7,
      on: false,
    });
    expect(fighter(s, OWN_ID)?.states.size).toBe(0);
    // Una muerte en `GTM` es sin animación.
    const viaGtm = run(started(), T0, {
      kind: "fight.turnStats",
      entries: [
        { id: OWN_ID, dead: false, hp: 1, ap: 1, mp: 1, cell: 28, hpMax: 9 },
        { id: -1, dead: true },
      ],
    });
    expect(fighter(viaGtm, -1)?.dead).toBe(true);
    expect(viaGtm.actors.get(-1)?.anim).toBeNull();
  });

  it("fight: a GA;950 before the GM of its fighter leaves no chat event", () => {
    // GameActionsEx.as:389-400: sin sprite el Flash no escribe nada; `pvm.jsonl:10-13`.
    let s = run(world(), T0, join(2));
    s = act(s, 950, OWN_ID, `${OWN_ID},8,0`, {
      t: "state",
      targetId: OWN_ID,
      stateId: 8,
      on: false,
    });
    s = run(
      s,
      T0,
      gm(
        add(
          fighterPlayer({
            id: OWN_ID,
            cell: 28,
            team: 0,
            lp: 100,
            ap: 6,
            mp: 3,
          }),
        ),
      ),
    );
    const early = s.fight?.events.filter((e) => e.action.t === "state");
    expect(early).toEqual([]);
    // Con el luchador ya en el mapa el evento sigue guardándose.
    s = act(s, 950, OWN_ID, `${OWN_ID},8,1`, {
      t: "state",
      targetId: OWN_ID,
      stateId: 8,
      on: true,
    });
    expect(s.fight?.events.filter((e) => e.action.t === "state")).toHaveLength(
      1,
    );
  });

  it("fight: summon entry adds fighter", () => {
    const entry = add(fighterMonster({ id: -5, cell: 60, team: 0, lp: 40 }));
    const s = act(started(), 180, OWN_ID, "+60;1;0;-5", {
      t: "summon",
      type: 180,
      entry,
    });
    expect(fighter(s, -5)).toMatchObject({
      summonedBy: OWN_ID,
      team: 0,
      cell: 60,
      hp: 40,
    });
    expect(s.actors.get(-5)?.cell).toBe(60);
  });

  it("fight: 999 GDZ adds zone", () => {
    const seen: ServerPacket[] = [];
    const nested = (state: SessionState, p: ServerPacket, now: number) => {
      seen.push(p);
      return reduceFightPacket(
        state,
        {
          kind: "fight.zone",
          entries: [{ add: true, cell: 100, size: 3, color: 5 }],
        },
        now,
      );
    };
    const s = act(
      started(),
      999,
      OWN_ID,
      "GDZ+100;3;5",
      { t: "command", line: "GDZ+100;3;5" },
      null,
      T0,
      nested,
    );
    expect(seen).toHaveLength(1);
    expect(s.fight?.zones.get(100)).toEqual({ size: 3, color: 5 });
    const off = reduceFightPacket(
      s,
      {
        kind: "fight.zone",
        entries: [{ add: false, cell: 100, size: 3, color: 5 }],
      },
      T0,
    );
    expect(off.fight?.zones.size).toBe(0);
  });

  const MOVE_PARAMS = `a${cellToCode(28)}cbwdbK`;
  const moveAction: FightAction = { t: "move", path: MOVE_PARAMS };

  it("fight: own move in fight schedules GKK once per gaId", () => {
    let s = started();
    s = act(s, 1, OWN_ID, MOVE_PARAMS, moveAction, 7);
    const movement = s.actors.get(OWN_ID)?.movement;
    expect(movement?.gaId).toBe(7);
    expect(movement?.timeline.totalMs).toBeGreaterThan(0);
    expect(s.pending.acks).toEqual([
      {
        gaId: 7,
        dueAt: T0 + Math.ceil(movement?.timeline.totalMs ?? 0),
        kind: "fightMove",
      },
    ]);
    expect(s.pending.move).toMatchObject({ status: "moving", gaId: 7 });
    expect(fighter(s, OWN_ID)?.cell).toBe(100);
    expect(s.actors.get(OWN_ID)?.cell).toBe(100);
    // El placaje manda tres GA con el mismo n.
    s = act(s, 1, OWN_ID, MOVE_PARAMS, moveAction, 7);
    expect(s.pending.acks).toHaveLength(1);
  });

  it("fight: other fighter move is not acked", () => {
    const s = act(
      started(),
      1,
      -1,
      `a${cellToCode(100)}cbwdbK`,
      { t: "move", path: `a${cellToCode(100)}cbwdbK` },
      8,
    );
    expect(s.pending.acks).toEqual([]);
    expect(s.actors.get(-1)?.movement?.gaId).toBe(8);
    expect(fighter(s, -1)?.cell).toBe(s.actors.get(-1)?.cell);
  });

  it("fight: AI to slave sets controlledId and own move ack uses it", () => {
    let s = run(
      started(),
      T0,
      gm(add(fighterPlayer({ id: 50, cell: 60, team: 0 }))),
      {
        kind: "account.leaderInfo",
        id: 50,
        name: "Esclavo",
        level: 12,
        classId: 3,
        sex: 0,
        gfx: 31,
        colors: [null, null, null],
        items: "",
      },
      { kind: "demonis.controllableSummons", count: 1, max: 2, ids: [50] },
      { kind: "account.playedId", id: 50, source: "AI" },
    );
    expect(s.fight?.controlledId).toBe(50);
    expect(s.fight?.controlledInfo).toEqual({
      id: 50,
      name: "Esclavo",
      level: 12,
      classId: 3,
      gfx: 31,
    });
    expect(s.fight?.summons).toEqual({ count: 1, max: 2, controllable: [50] });
    // El personaje ya no es «yo»: su movimiento no se acusa.
    const own = act(s, 1, OWN_ID, MOVE_PARAMS, moveAction, 9);
    expect(own.pending.acks).toEqual([]);
    const slavePath = `a${cellToCode(60)}cbwdbK`;
    s = act(s, 1, 50, slavePath, { t: "move", path: slavePath }, 10);
    expect(s.pending.acks.map((a) => a.gaId)).toEqual([10]);
  });

  it("fight: AI to self clears controlledId", () => {
    let s = run(
      started(),
      T0,
      { kind: "account.playedId", id: 50, source: "AI" },
      {
        kind: "account.leaderInfo",
        id: 50,
        name: "E",
        level: 1,
        classId: 1,
        sex: 0,
        gfx: 1,
        colors: [null, null, null],
        items: "",
      },
    );
    expect(s.fight?.controlledId).toBe(50);
    s = run(s, T0, { kind: "account.playedId", id: OWN_ID, source: "Aa" });
    expect(s.fight?.controlledId).toBeNull();
    expect(s.fight?.controlledInfo).toBeNull();
    // Fuera de pelea no cambia nada.
    const w = world();
    expect(
      reduce(w, { kind: "account.playedId", id: 50, source: "AI" }, T0),
    ).toBe(w);
  });

  it("fight: empty SC is a no-op", () => {
    const s = started();
    expect(
      reduce(s, { kind: "spell.cooldown", spellId: null, turns: null }, T0),
    ).toBe(s);
    const set = reduce(
      s,
      { kind: "spell.cooldown", spellId: 101, turns: 3 },
      T0,
    );
    expect(set.fight?.spellCasts.get(OWN_ID)?.cooldowns.get(101)).toBe(3);
    expect(reduce(s, { kind: "spell.option", canSeeAll: true }, T0)).toBe(s);
  });

  it("fight: SLA sets cooldown of played fighter", () => {
    let s = started();
    s = run(s, T0, {
      kind: "spell.launchedCooldown",
      fighterId: OWN_ID,
      spellId: 101,
      cell: 100,
      cooldown: 4,
    });
    expect(s.fight?.spellCasts.get(OWN_ID)?.cooldowns.get(101)).toBe(4);
    const other = run(s, T0, {
      kind: "spell.launchedCooldown",
      fighterId: -1,
      spellId: 102,
      cell: 1,
      cooldown: 4,
    });
    expect(other.fight?.spellCasts.get(-1)).toBeUndefined();
    expect(other.fight?.spellCasts.get(OWN_ID)?.cooldowns.has(102)).toBe(false);
    // Un lanzamiento previo se olvida; 0 borra el enfriamiento.
    const cast = act(s, 300, OWN_ID, "101,100", {
      t: "spell",
      spellId: 102,
      cell: 100,
      gfx: 0,
      level: 1,
      visualType: 0,
      anim: { kind: "none" },
      front: true,
    });
    expect(cast.fight?.spellCasts.get(OWN_ID)?.lastCast.has(102)).toBe(true);
    const cleared = run(cast, T0, {
      kind: "spell.launchedCooldown",
      fighterId: OWN_ID,
      spellId: 102,
      cell: 100,
      cooldown: 0,
    });
    expect(cleared.fight?.spellCasts.get(OWN_ID)?.lastCast.has(102)).toBe(
      false,
    );
    expect(cleared.fight?.spellCasts.get(OWN_ID)?.cooldowns.has(102)).toBe(
      false,
    );
    // Con el control cambiado, «jugado» es el esclavo.
    const slave = run(
      started(),
      T0,
      { kind: "account.playedId", id: 50, source: "AI" },
      {
        kind: "spell.launchedCooldown",
        fighterId: 50,
        spellId: 9,
        cell: 1,
        cooldown: 2,
      },
    );
    expect(slave.fight?.spellCasts.get(50)?.cooldowns.get(9)).toBe(2);
  });

  it("fight: cast opens and GA102 -0 closes", () => {
    const spell: FightAction = {
      t: "spell",
      spellId: 101,
      cell: 100,
      gfx: 0,
      level: 3,
      visualType: 0,
      anim: { kind: "none" },
      front: true,
    };
    let s = act(
      started(),
      300,
      OWN_ID,
      "101,100,0,3,0,-1,1",
      spell,
      null,
      T0 + 50,
    );
    const casts = s.fight?.spellCasts.get(OWN_ID);
    expect(casts?.perTurn.get(101)).toBe(1);
    expect(casts?.perTarget.get("101:-1")).toBe(1);
    expect(casts?.lastCast.get(101)).toBe(casts?.ownTurns);
    expect(s.pending.fight.castOpenSince).toBe(T0 + 50);
    s = act(s, 300, OWN_ID, "101,100,0,3,0,-1,1", spell, null, T0 + 60);
    expect(s.fight?.spellCasts.get(OWN_ID)?.perTurn.get(101)).toBe(2);
    // Un gasto de PA con delta distinto de 0, o de otro, no cierra.
    s = act(s, 102, OWN_ID, `${OWN_ID},-3`, {
      t: "ap",
      type: 102,
      targetId: OWN_ID,
      delta: -3,
    });
    expect(s.pending.fight.castOpenSince).not.toBeNull();
    s = act(
      s,
      102,
      -1,
      "-1,-0",
      { t: "ap", type: 102, targetId: -1, delta: 0 },
      null,
      T0 + 800,
    );
    expect(s.pending.fight.castOpenSince).not.toBeNull();
    s = act(
      s,
      102,
      OWN_ID,
      `${OWN_ID},-0`,
      { t: "ap", type: 102, targetId: OWN_ID, delta: -0 },
      null,
      T0 + 850,
    );
    expect(s.pending.fight.castOpenSince).toBeNull();
    // Un hechizo ajeno no se registra.
    const foreign = act(started(), 300, -1, "101,28", spell);
    expect(foreign.fight?.spellCasts.size).toBe(0);
    expect(foreign.pending.fight.castOpenSince).toBeNull();
  });

  it("fight: cooldown decrements on played turn start", () => {
    let s = started();
    s = run(s, T0, {
      kind: "spell.launchedCooldown",
      fighterId: OWN_ID,
      spellId: 101,
      cell: 1,
      cooldown: 2,
    });
    s = act(s, 300, OWN_ID, "102,100", {
      t: "spell",
      spellId: 102,
      cell: 100,
      gfx: 0,
      level: 1,
      visualType: 0,
      anim: { kind: "none" },
      front: true,
    });
    const turn = (st: SessionState, id: number, passive = false) =>
      run(
        st,
        T0,
        { kind: "fight.turnEnd", id },
        { kind: "fight.turnStart", id, durationMs: 1, total: 1, passive },
      );
    // Turno ajeno: nada cambia.
    let t = turn(s, -1);
    expect(t.fight?.spellCasts.get(OWN_ID)).toMatchObject({ ownTurns: 0 });
    // Turno propio pasivo: nada cambia.
    t = turn(t, OWN_ID, true);
    expect(t.fight?.spellCasts.get(OWN_ID)?.cooldowns.get(101)).toBe(2);
    t = turn(t, OWN_ID);
    const c1 = t.fight?.spellCasts.get(OWN_ID);
    expect(c1?.cooldowns.get(101)).toBe(1);
    expect(c1?.ownTurns).toBe(1);
    expect(c1?.perTurn.size).toBe(0);
    expect(c1?.perTarget.size).toBe(0);
    expect(c1?.lastCast.get(102)).toBe(0);
    t = turn(t, OWN_ID);
    expect(t.fight?.spellCasts.get(OWN_ID)?.cooldowns.has(101)).toBe(false);
    expect(t.fight?.spellCasts.get(OWN_ID)?.ownTurns).toBe(2);
  });

  const END: FightEndPacket = {
    kind: "fight.end",
    durationMs: 52130,
    stars: null,
    initiatorId: 20,
    type: 0,
    lines: [
      {
        kind: "xp",
        result: 2,
        id: OWN_ID,
        name: "Dcuno",
        level: 12,
        bonus: 0,
        dead: false,
        xpMin: 0,
        xp: 0,
        xpMax: 5000,
        xpWon: 5132,
        xpGuild: 6000,
        xpMount: 132,
        drops: [{ templateId: 286, quantity: 2, rarity: null }],
        kamas: 54,
      },
    ],
  };

  it("fight: GE ends and next GDM clears fight", () => {
    const base = started();
    let s: SessionState = {
      ...base,
      pending: {
        ...base.pending,
        fight: { ...base.pending.fight, passQueued: true },
      },
    };
    s = run(s, T0 + 1000, END);
    expect(s.fight).toMatchObject({
      phase: "ended",
      turn: null,
      result: { durationMs: 52130, initiatorId: 20, type: 0 },
    });
    expect(s.pending.fight).toMatchObject({
      gameCreateDue: true,
      passQueued: false,
    });
    expect(s.fight?.events.at(-1)?.action).toEqual({ t: "end" });
    expect(s.lastFightResult).toBeNull();
    // Mientras `fight` no es null, los `GM` siguen en formato pelea (F1).
    const next = run(s, T0 + 2000, {
      kind: "map.data",
      mapId: 10000,
      date: "0802221745",
      key: "",
    });
    expect(next.fight).toBeNull();
    expect(next.lastFightResult).toEqual(s.fight?.result);
    expect(next.actors.size).toBe(0);
    // Un GDM sin pelea terminada no toca `fight`.
    const mid = run(started(), T0, {
      kind: "map.data",
      mapId: 10000,
      date: "0802221745",
      key: "",
    });
    expect(mid.fight).not.toBeNull();
    expect(mid.lastFightResult).toBeNull();
  });

  it("fight: Im034 before GE keeps the lost energy with the result", () => {
    // `onPlayerLoose` manda `Im034;<energía>` antes del `GE` (`Fight.java:4908`, `:5148` y `:4917`).
    const im = parseServer("Im034;110", DEFAULT_PARSE_CONTEXT);
    expect(started().fight?.energyLost).toBeNull();
    const s = run(started(), T0 + 900, im, END);
    expect(s.fight?.energyLost).toBe(110);
    // La línea de chat sigue saliendo.
    expect(s.chat.lines.at(-1)?.info).toMatchObject({ type: 0, id: 34 });
    const next = run(s, T0 + 2000, {
      kind: "map.data",
      mapId: 10000,
      date: "0802221745",
      key: "",
    });
    expect(next.lastFightResult).toEqual(s.fight?.result);
    expect(next.lastFightEnergyLost).toBe(110);
    // Fuera de pelea un `Im034` no se asocia a nada.
    expect(run(world(), T0, im).lastFightEnergyLost).toBeNull();
    // Una pelea nueva empieza sin energía perdida, aunque la anterior la tuviera.
    expect(run(next, T0 + 3000, join()).fight?.energyLost).toBeNull();
  });

  it("fight: GICe leaves a fight chat line", () => {
    // `GICe` (`SocketManager.java:629-638`, colocación rechazada): el Flash parpadea la casilla; aquí, una línea.
    const s = run(
      inFight(),
      T0 + 100,
      parseServer("GICe", DEFAULT_PARSE_CONTEXT),
    );
    const line = s.chat.lines.at(-1);
    expect(line).toMatchObject({
      at: T0 + 100,
      kind: "fight",
      channel: "i",
      parts: [{ t: "text", v: "No puedes colocarte ahí" }],
    });
    // El estado de pelea no cambia.
    expect(s.fight?.phase).toBe("placement");
  });

  it("fight: GV leaves immediately", () => {
    const s = run(started(), T0, { kind: "fight.leave" });
    expect(s.fight).toBeNull();
    expect(s.lastFightResult).toBeNull();
    expect(s.pending.fight.gameCreateDue).toBe(true);
  });

  it("fight: duel invite and accept", () => {
    const w = world();
    expect(w.duel).toBeNull();
    let s = reduce(w, movePacket(900, 99, String(OWN_ID)), T0);
    expect(s.duel).toEqual({ from: 99, to: OWN_ID });
    s = reduce(s, movePacket(901, 99, String(OWN_ID)), T0);
    expect(s.duel).toBeNull();
    s = reduce(w, movePacket(900, OWN_ID, "77"), T0);
    expect(s.duel).toEqual({ from: OWN_ID, to: 77 });
    s = reduce(s, movePacket(902, 77, String(OWN_ID)), T0);
    expect(s.duel).toBeNull();
    // Un reto ajeno no es del personaje.
    expect(reduce(w, movePacket(900, 98, "99"), T0).duel).toBeNull();
  });

  it("fight: events are numbered and capped", () => {
    let s = started();
    for (let i = 0; i < FIGHT_EVENTS_MAX + 20; i++) {
      s = act(s, 104, -1, "", { t: "tackle" }, 1);
    }
    expect(s.fight?.events).toHaveLength(FIGHT_EVENTS_MAX);
    const last = s.fight?.events.at(-1);
    expect(last?.seq).toBe(s.fight?.eventSeq);
    expect(s.fight?.events[1]?.seq).toBe((s.fight?.events[0]?.seq ?? 0) + 1);
    expect(last).toMatchObject({ actorId: -1, action: { t: "tackle" } });
  });
});

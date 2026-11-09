/**
 * Intenciones de pelea y programador (sprint 17, T6). Los tests de reglas parten de un estado
 * construido con `makeFight`/`makeFighter` sobre el mapa 10000 (personaje 38 en la celda 28); los
 * del programador usan `createMoveScheduler` con reloj simulado y los de sesión (GC1, duelo,
 * héroes) pasan líneas reales por `createSession`.
 */

import { out } from "@dc/protocol";
import { describe, expect, it } from "vitest";
import { createFakeClock, type FakeClock } from "../../src/clock";
import { handleIntent, type Intent } from "../../src/intents/index";
import type { LangData } from "../../src/lang/types";
import { reduceLocal } from "../../src/movement/local";
import { createMoveScheduler } from "../../src/movement/scheduler";
import { reduce } from "../../src/reduce";
import { cellToCode, encodePath } from "../../src/rules";
import {
  selectEnemyCells,
  selectFightPath,
  selectIsMyTurn,
  selectOccupiedCells,
  selectReachable,
  selectSpellCast,
  selectSpellCooldown,
} from "../../src/selectors/fight";
import type { FightState } from "../../src/state/fight";
import type { SessionState } from "../../src/state/types";
import { makeFight, makeFighter, packet } from "../helpers";
import { enterWorld, gaMove, OWN_ID, playerGm } from "../movement/harness";

const W = 15;

/** Grado del lang: índices 2 PA, 3-4 PO, 8 LdV, 12-14 límites, 15 zonas. */
function row(
  ap: number,
  poMin: number,
  poMax: number,
  interval = 0,
): unknown[] {
  return [
    [],
    [],
    ap,
    poMin,
    poMax,
    40,
    100,
    false,
    true,
    false,
    false,
    0,
    0,
    0,
    interval,
    "Pa",
    [],
    [],
    1,
  ];
}

const lang: LangData = {
  spells: { S: { "141": { l1: row(5, 1, 2, 2) } } },
};

const TURN = {
  actorId: OWN_ID,
  total: 1,
  startedAt: 0,
  durationMs: 30000,
  passive: false,
};

/** Pelea activa: yo (equipo 0, celda 28, 6 PA, 3 PM) y un monstruo (equipo 1, celda 100). */
function activeState(
  over: Partial<FightState> = {},
  patch: (s: SessionState) => SessionState = (s) => s,
): SessionState {
  const base = enterWorld().session.getState();
  return patch({
    ...base,
    spells: {
      byId: new Map([[141, { id: 141, level: 1 }]]),
      shortcuts: new Map(),
      boosts: new Map(),
      upgradeErrors: 0,
      forgetOpen: false,
    },
    fight: makeFight({
      phase: "active",
      myTeam: 0,
      placementCells: [
        [28, 42, 57],
        [100, 101],
      ],
      fighters: new Map([
        [OWN_ID, makeFighter(OWN_ID, { cell: 28, ap: 6, mp: 3 })],
        [-1, makeFighter(-1, { team: 1, cell: 100, hp: 30 })],
      ]),
      turnOrder: [OWN_ID, -1],
      turn: TURN,
      ...over,
    }),
  });
}

function placementState(
  over: Partial<FightState> = {},
  patch: (s: SessionState) => SessionState = (s) => s,
): SessionState {
  return activeState({ phase: "placement", turn: null, ...over }, patch);
}

const run = (s: SessionState, i: Intent, now = 5000) =>
  handleIntent(s, i, now, lang);
const lines = (o: { effects: { type: string; line?: string }[] }): string[] =>
  o.effects.flatMap((e) => (e.type === "send" && e.line ? [e.line] : []));

function expectRefused(
  s: SessionState,
  i: Intent,
  reason: string,
  now = 5000,
): void {
  const o = run(s, i, now);
  expect(o.result).toEqual({ ok: false, reason });
  expect(o.effects).toEqual([]);
  expect(o.state).toBe(s);
}

describe("fight intents: placement", () => {
  it("fightPlace: refuses foreign and occupied cells", () => {
    const s = placementState({}, (st) => st);
    const ally = {
      ...s.fight,
    } as FightState;
    const withAlly: SessionState = {
      ...s,
      fight: {
        ...ally,
        fighters: new Map(ally.fighters).set(39, makeFighter(39, { cell: 42 })),
      },
    };
    const o = run(withAlly, { type: "fightPlace", cell: 57 });
    expect(o.result).toEqual({ ok: true });
    expect(lines(o)).toEqual(["Gp57"]);
    expectRefused(withAlly, { type: "fightPlace", cell: 100 }, "notMyPlace");
    expectRefused(withAlly, { type: "fightPlace", cell: 3 }, "notMyPlace");
    expectRefused(withAlly, { type: "fightPlace", cell: 42 }, "occupied");
    expectRefused(activeState(), { type: "fightPlace", cell: 57 }, "phase");
    expectRefused(withAlly, { type: "fightPlace", cell: 1.5 }, "invalid");
    const ready: SessionState = {
      ...withAlly,
      fight: {
        ...(withAlly.fight as FightState),
        fighters: new Map(withAlly.fight?.fighters).set(
          OWN_ID,
          makeFighter(OWN_ID, { cell: 28, ready: true }),
        ),
      },
    };
    expectRefused(ready, { type: "fightPlace", cell: 57 }, "ready");
    const noFight = { ...withAlly, fight: null };
    expectRefused(noFight, { type: "fightPlace", cell: 57 }, "phase");
  });

  it("fightSwap and fightMoveControlled: ally, ready and place rules", () => {
    const base = placementState();
    const fight = base.fight as FightState;
    const mk = (extra: ReturnType<typeof makeFighter>[]): SessionState => ({
      ...base,
      fight: {
        ...fight,
        fighters: new Map([
          ...fight.fighters,
          ...extra.map((f) => [f.id, f] as const),
        ]),
      },
    });
    const s = mk([makeFighter(39, { cell: 42 })]);
    const swap = run(s, { type: "fightSwap", fighterId: 39 });
    expect(lines(swap)).toEqual(["Gm39"]);
    expectRefused(s, { type: "fightSwap", fighterId: -1 }, "notAlly");
    expectRefused(s, { type: "fightSwap", fighterId: 555 }, "notAlly");
    expectRefused(
      mk([makeFighter(39, { cell: 42, ready: true })]),
      { type: "fightSwap", fighterId: 39 },
      "ready",
    );
    expectRefused(activeState(), { type: "fightSwap", fighterId: 39 }, "phase");
    const mv = run(s, { type: "fightMoveControlled", fighterId: 39, cell: 57 });
    expect(lines(mv)).toEqual(["Gm39;57"]);
    expectRefused(
      s,
      { type: "fightMoveControlled", fighterId: 39, cell: 100 },
      "notMyPlace",
    );
    expectRefused(
      s,
      { type: "fightMoveControlled", fighterId: -1, cell: 57 },
      "notAlly",
    );
  });

  it("fightReady: sends GR and records lastReadyAt", () => {
    const s = placementState();
    const o = run(s, { type: "fightReady", ready: true }, 7000);
    expect(lines(o)).toEqual(["GR1"]);
    expect(o.state.pending.fight.lastReadyAt).toBe(7000);
    expect(lines(run(s, { type: "fightReady", ready: false }))).toEqual([
      "GR0",
    ]);
    expectRefused(activeState(), { type: "fightReady", ready: true }, "phase");
  });

  it("leaveFight and kickFromFight", () => {
    expect(lines(run(activeState(), { type: "leaveFight" }))).toEqual(["GQ"]);
    expectRefused(
      { ...activeState(), fight: null },
      { type: "leaveFight" },
      "phase",
    );
    expect(
      lines(run(placementState(), { type: "kickFromFight", playerId: 39 })),
    ).toEqual(["GQ39"]);
    expectRefused(
      activeState(),
      { type: "kickFromFight", playerId: 39 },
      "phase",
    );
  });
});

describe("fight intents: moving and casting", () => {
  it("fightMove: 4 directions limited by MP", () => {
    const s = activeState();
    const o = run(s, { type: "fightMove", cell: 42 });
    expect(o.result).toEqual({ ok: true });
    expect(lines(o)).toEqual([`GA001${encodePath([28, 42], W)}`]);
    expect(o.state.pending.move.status).toBe("transmitting");
    // 3 pasos con 3 PM
    expect(selectFightPath(s, 71)).toHaveLength(3);
    expect(lines(run(s, { type: "fightMove", cell: 71 }))).toEqual([
      `GA001${encodePath([28, 42, 56, 71], W)}`,
    ]);
    // 4 pasos con 3 PM, diagonal sin paso y celda no caminable
    expectRefused(s, { type: "fightMove", cell: 85 }, "noPath");
    expectRefused(s, { type: "fightMove", cell: 43 }, "noPath");
    expectRefused(s, { type: "fightMove", cell: 28 }, "noPath");
    const noMp = activeState({
      fighters: new Map([[OWN_ID, makeFighter(OWN_ID, { cell: 28, mp: 0 })]]),
    });
    expectRefused(noMp, { type: "fightMove", cell: 42 }, "noMp");
    expect(selectFightPath(noMp, 42)).toBeNull();
    // ocupada por el enemigo: no se puede acabar encima
    const blocked = activeState({
      fighters: new Map([
        [OWN_ID, makeFighter(OWN_ID, { cell: 28, mp: 3 })],
        [-1, makeFighter(-1, { team: 1, cell: 42 })],
      ]),
    });
    expect(selectFightPath(blocked, 42)).toBeNull();
    // ya transmitiendo
    expectRefused(o.state, { type: "fightMove", cell: 57 }, "busy");
  });

  it("fightMove: refuses when not my turn", () => {
    expectRefused(
      activeState({ turn: { ...TURN, actorId: -1 } }),
      { type: "fightMove", cell: 42 },
      "notMyTurn",
    );
    expectRefused(
      activeState({ turn: null }),
      { type: "fightMove", cell: 42 },
      "notMyTurn",
    );
    expectRefused(placementState(), { type: "fightMove", cell: 42 }, "phase");
    expectRefused(
      { ...activeState(), phase: "login" },
      { type: "fightMove", cell: 42 },
      "phase",
    );
  });

  it("fightMove: controlled entity moves with its own cell and MP", () => {
    const s = activeState(
      {
        controlledId: -7,
        turn: { ...TURN, actorId: -7 },
        fighters: new Map([
          [OWN_ID, makeFighter(OWN_ID, { cell: 28, mp: 3 })],
          [-7, makeFighter(-7, { cell: 100, mp: 1 })],
        ]),
      },
      (st) => st,
    );
    expect(selectIsMyTurn(s)).toBe(true);
    const path = selectFightPath(s, 85);
    expect(path).toEqual([85]);
  });

  it("castSpell: local reasons block sending", () => {
    const s = activeState();
    const ok = run(s, { type: "castSpell", spellId: 141, cell: 57 });
    expect(ok.result).toEqual({ ok: true });
    expect(lines(ok)).toEqual(["GA300141;57"]);
    expectRefused(
      s,
      { type: "castSpell", spellId: 999, cell: 57 },
      "unknownSpell",
    );
    expectRefused(s, { type: "castSpell", spellId: 141, cell: 100 }, "range");
    expectRefused(s, { type: "castSpell", spellId: 141, cell: 9999 }, "cell");
    expectRefused(
      activeState({ turn: { ...TURN, actorId: -1 } }),
      { type: "castSpell", spellId: 141, cell: 57 },
      "notMyTurn",
    );
    expectRefused(
      activeState({
        fighters: new Map([[OWN_ID, makeFighter(OWN_ID, { cell: 28, ap: 4 })]]),
      }),
      { type: "castSpell", spellId: 141, cell: 57 },
      "ap",
    );
    expectRefused(
      placementState(),
      { type: "castSpell", spellId: 141, cell: 57 },
      "phase",
    );
    // enfriamiento de 2 turnos lanzado en este turno propio
    const cooling = activeState({
      spellCasts: new Map([
        [
          OWN_ID,
          {
            perTurn: new Map(),
            perTarget: new Map(),
            cooldowns: new Map(),
            lastCast: new Map([[141, 3]]),
            ownTurns: 3,
          },
        ],
      ]),
    });
    expectRefused(
      cooling,
      { type: "castSpell", spellId: 141, cell: 57 },
      "cooldown",
    );
    expect(selectSpellCooldown(cooling, lang, 141)).toBe(2);
    expect(selectSpellCast(cooling, lang, 141, 57)).toEqual({
      ok: false,
      reason: "cooldown",
    });
    expect(selectSpellCast(s, lang, 141, 57)).toEqual({ ok: true });
  });

  it("castSpell: refuses within 500 ms of ready", () => {
    const base = activeState();
    const at = (readyAt: number | null): SessionState => ({
      ...base,
      pending: {
        ...base.pending,
        fight: { ...base.pending.fight, lastReadyAt: readyAt },
      },
    });
    const intent: Intent = { type: "castSpell", spellId: 141, cell: 57 };
    expectRefused(at(4700), intent, "tooSoonAfterReady", 5000);
    expectRefused(at(4501), intent, "tooSoonAfterReady", 5000);
    expect(run(at(4500), intent, 5000).result).toEqual({ ok: true });
    expect(run(at(null), intent, 5000).result).toEqual({ ok: true });
  });

  it("weaponAttack: turn, open cast and pending acks", () => {
    const s = activeState();
    expect(lines(run(s, { type: "weaponAttack", cell: 57 }))).toEqual([
      "GA30357",
    ]);
    expectRefused(
      activeState({ turn: { ...TURN, actorId: -1 } }),
      { type: "weaponAttack", cell: 57 },
      "notMyTurn",
    );
    const casting: SessionState = {
      ...s,
      pending: {
        ...s.pending,
        fight: { ...s.pending.fight, castOpenSince: 4800 },
      },
    };
    expectRefused(casting, { type: "weaponAttack", cell: 57 }, "busy");
    const acking: SessionState = {
      ...s,
      pending: {
        ...s.pending,
        acks: [{ gaId: 3, dueAt: 6000, kind: "fightMove" }],
      },
    };
    expectRefused(acking, { type: "weaponAttack", cell: 57 }, "busy");
    expectRefused(
      placementState(),
      { type: "weaponAttack", cell: 57 },
      "phase",
    );
  });

  it("selectors: turn, occupied, enemies and reachable cells", () => {
    const s = activeState({
      fighters: new Map([
        [OWN_ID, makeFighter(OWN_ID, { cell: 28, mp: 3 })],
        [-1, makeFighter(-1, { team: 1, cell: 100 })],
        [-2, makeFighter(-2, { team: 1, cell: 101, dead: true })],
        [-3, makeFighter(-3, { team: 1, cell: 102, hidden: true })],
        [39, makeFighter(39, { team: 0, cell: 42 })],
      ]),
    });
    expect(selectIsMyTurn(s)).toBe(true);
    expect(selectIsMyTurn(placementState())).toBe(false);
    expect([...selectOccupiedCells(s)].sort((a, b) => a - b)).toEqual([
      28, 42, 100,
    ]);
    expect([...selectEnemyCells(s)]).toEqual([100]);
    const reach = selectReachable(s);
    // el aliado en 42 cierra la única salida del personaje
    expect(reach.size).toBe(0);
    const open = selectReachable(activeState());
    expect(open.get(42)).toBe(1);
    expect(open.get(56)).toBe(2);
    expect(open.has(28)).toBe(false);
    expect(selectReachable(activeState({ turn: null })).size).toBe(0);
  });
});

// Programador con estados construidos ---------------------------------------------------------

interface Rig {
  clock: FakeClock;
  sent: string[];
  state(): SessionState;
  set(next: SessionState): void;
  stop(): void;
}

function rig(initial: SessionState, clock = createFakeClock(1000)): Rig {
  let state = initial;
  const sent: string[] = [];
  const scheduler = createMoveScheduler({
    clock,
    send: (line) => sent.push(line),
    apply: (ev) => {
      state = reduceLocal(state, ev, clock.now());
      scheduler.sync(state);
    },
  });
  scheduler.sync(state);
  return {
    clock,
    sent,
    state: () => state,
    set(next) {
      state = next;
      scheduler.sync(state);
    },
    stop: () => scheduler.dispose(),
  };
}

const withPending = (
  s: SessionState,
  patch: Partial<SessionState["pending"]["fight"]>,
  acks: SessionState["pending"]["acks"] = s.pending.acks,
): SessionState => ({
  ...s,
  pending: { ...s.pending, acks, fight: { ...s.pending.fight, ...patch } },
});

const OWN_ACK = [{ gaId: 7, dueAt: 2500, kind: "fightMove" as const }];

describe("fight scheduler", () => {
  it("passTurn: queued until own GKK then sends Gt", () => {
    const r = rig(withPending(activeState(), {}, OWN_ACK));
    const o = handleIntent(
      r.state(),
      { type: "passTurn" },
      r.clock.now(),
      lang,
    );
    expect(o.result).toEqual({ ok: true, queued: true });
    expect(o.effects).toEqual([]);
    expect(o.state.pending.fight.passQueued).toBe(true);
    r.set(o.state);
    r.clock.advance(1499);
    expect(r.sent).toEqual([]);
    r.clock.advance(1);
    expect(r.sent).toEqual([out.move.ack(7), out.fight.pass()]);
    expect(r.state().pending.fight.passQueued).toBe(false);
    // "fightMove" no suma BN
    expect(r.state().pending.awaitingBn).toBe(0);
    r.clock.advance(10000);
    expect(r.sent).toHaveLength(2);
    r.stop();
  });

  it("passTurn: sends at once with no acks and no open cast", () => {
    const s = activeState();
    const o = run(s, { type: "passTurn" });
    expect(o.result).toEqual({ ok: true });
    expect(lines(o)).toEqual(["Gt"]);
    expectRefused(
      activeState({ turn: { ...TURN, actorId: -1 } }),
      { type: "passTurn" },
      "notMyTurn",
    );
    expectRefused(placementState(), { type: "passTurn" }, "phase");
    // un lanzamiento abierto desde hace 1500 ms o más ya no bloquea
    const stale = withPending(s, { castOpenSince: 3500 });
    expect(lines(run(stale, { type: "passTurn" }, 5000))).toEqual(["Gt"]);
  });

  it("passTurn: queued until GA102 -0 after cast", () => {
    const open = withPending(activeState(), { castOpenSince: 1000 });
    const r = rig(open);
    const o = handleIntent(r.state(), { type: "passTurn" }, 1000, lang);
    expect(o.result).toEqual({ ok: true, queued: true });
    r.set(o.state);
    r.clock.advance(800);
    expect(r.sent).toEqual([]);
    // llega GA;102 -0: castOpenSince = null
    r.set(withPending(r.state(), { castOpenSince: null }));
    expect(r.sent).toEqual(["Gt"]);
    expect(r.state().pending.fight.passQueued).toBe(false);
    r.stop();
  });

  it("passTurn: closes an open cast after 1500 ms without GA102", () => {
    const r = rig(withPending(activeState(), { castOpenSince: 1000 }));
    const o = handleIntent(r.state(), { type: "passTurn" }, 1000, lang);
    r.set(o.state);
    r.clock.advance(1499);
    expect(r.sent).toEqual([]);
    expect(r.state().pending.fight.castOpenSince).toBe(1000);
    r.clock.advance(1);
    expect(r.state().pending.fight.castOpenSince).toBeNull();
    expect(r.sent).toEqual(["Gt"]);
    r.stop();
  });

  it("passTurn: dropped when turn changes", () => {
    const r = rig(withPending(activeState(), { passQueued: true }, OWN_ACK));
    // GTF / GTS: el reducer de T5 baja passQueued y cambia el turno
    r.set(
      withPending(
        {
          ...r.state(),
          fight: {
            ...(r.state().fight as FightState),
            turn: { ...TURN, actorId: -1 },
          },
        },
        { passQueued: false },
      ),
    );
    r.clock.advance(5000);
    expect(r.sent).toEqual([out.move.ack(7)]);
    // aunque siga marcado, sin turno propio no sale (turno de otro actor)
    const r2 = rig(
      withPending(activeState({ turn: { ...TURN, actorId: -1 } }), {
        passQueued: true,
      }),
    );
    r2.clock.advance(5000);
    expect(r2.sent).toEqual([]);
    r.stop();
    r2.stop();
  });

  it("scheduler: GC1 once when gameCreateDue and no acks, never twice", () => {
    const r = rig(withPending(activeState(), { gameCreateDue: true }, OWN_ACK));
    r.clock.advance(1499);
    expect(r.sent).toEqual([]);
    r.clock.advance(1);
    expect(r.sent).toEqual([out.move.ack(7), out.game.gameCreate()]);
    expect(r.state().pending.fight.gameCreateDue).toBe(false);
    r.clock.advance(10000);
    expect(r.sent).toHaveLength(2);
    r.stop();
  });
});

// Sesiones con líneas reales -----------------------------------------------------------------

type World = ReturnType<typeof enterWorld>;

const fighterGm = (
  id: number,
  cell: number,
  team: 0 | 1,
  name = `Pj${id}`,
): string =>
  `GM|+${cell};1;0;${id};${name};8;80^100;0;12;0,0,0,12357;ff8800;-1;3a2b1c;1f4,,,,;100;6;3;0;5;-5;10;0;2;3;${team};;`;

const GE_LINE =
  "GE52130;20|-1|0|2;12345;Dcuno;12;0;0;0;5000;5132;6000;132;;286~2,8063~1~3;54|0;-1;31;2;0;1;0;0;0;;;;|";

/** Duelo 38 (equipo 0, celda 28) contra 39 (equipo 1, celda 100); empieza el turno de `first`. */
function startDuel(w: World, myTeam: 0 | 1, first = OWN_ID): void {
  const gtm = `GTM|38;0;100;6;3;28;;100|39;0;100;6;3;100;;100`;
  for (const line of [
    "GJK2|0|1|0|30000|0",
    `GP${cellToCode(28)}${cellToCode(42)}|${cellToCode(100)}${cellToCode(101)}|${myTeam}`,
    fighterGm(38, 28, 0),
    fighterGm(39, 100, 1),
    "GS",
    "GTL|38|39",
    `GTS${first}|30000|1`,
    gtm,
  ]) {
    w.emit(line);
  }
  w.fake.sent.length = 0;
}

const move1 = (
  w: World,
  gaId: number,
  actor: number,
  from: number,
  to: number,
) => w.emit(gaMove(gaId, actor, from, encodePath([from, to], W)));

describe("fight session flow", () => {
  it("GC1: sent after GE once acks drain", () => {
    const w = enterWorld();
    startDuel(w, 0);
    move1(w, 5, OWN_ID, 28, 42);
    expect(w.session.getState().pending.acks).toHaveLength(1);
    expect(w.session.getState().pending.acks[0]?.kind).toBe("fightMove");
    w.emit(GE_LINE);
    expect(w.session.getState().pending.fight.gameCreateDue).toBe(true);
    expect(w.sent()).toEqual([]);
    w.clock.advance(5000);
    expect(w.sent()).toEqual(["GKK5", "GC1"]);
    expect(w.session.getState().pending.fight.gameCreateDue).toBe(false);
    w.clock.advance(10000);
    expect(w.sent()).toEqual(["GKK5", "GC1"]);
    // sin GV después de GE: la pelea sigue "ended" hasta el GDM
    expect(w.session.getState().fight?.phase).toBe("ended");
  });

  it("GC1: sent after GE at once when there are no acks", () => {
    const w = enterWorld();
    startDuel(w, 0);
    w.emit(GE_LINE);
    expect(w.sent()).toEqual(["GC1"]);
  });

  it("GC1: sent immediately after GV", () => {
    const w = enterWorld();
    startDuel(w, 0);
    w.emit("GV");
    expect(w.session.getState().fight).toBeNull();
    expect(w.sent()).toEqual(["GC1"]);
    w.clock.advance(5000);
    expect(w.sent()).toEqual(["GC1"]);
  });

  it("passTurn: session queues behind GKK and cast, drops on turn change", () => {
    const w = enterWorld();
    startDuel(w, 0);
    // detrás del GKK propio
    move1(w, 5, OWN_ID, 28, 42);
    expect(w.session.do({ type: "passTurn" })).toEqual({
      ok: true,
      queued: true,
    });
    expect(w.sent()).toEqual([]);
    w.clock.advance(5000);
    expect(w.sent()).toEqual(["GKK5", "Gt"]);
    // detrás del GA;102 -0
    w.fake.sent.length = 0;
    w.emit("GA;300;38;141,57,0,1,0,-1,1");
    expect(w.session.getState().pending.fight.castOpenSince).not.toBeNull();
    expect(w.session.do({ type: "passTurn" })).toEqual({
      ok: true,
      queued: true,
    });
    expect(w.sent()).toEqual([]);
    w.emit("GA;102;38;38,-0");
    expect(w.sent()).toEqual(["Gt"]);
    // en cola y llega el cambio de turno: se descarta
    w.fake.sent.length = 0;
    w.emit("GA;300;38;141,57,0,1,0,-1,1");
    w.session.do({ type: "passTurn" });
    w.emit("GTF38");
    w.emit("GTS39|30000|2");
    w.emit("GA;102;38;38,-0");
    w.clock.advance(5000);
    expect(w.sent()).toEqual([]);
    expect(w.session.getState().pending.fight.passQueued).toBe(false);
  });

  it("duel: challenge accept refuse lines", () => {
    const w = enterWorld();
    w.emit(playerGm(77, 100));
    expect(w.session.do({ type: "challengePlayer", playerId: 77 })).toEqual({
      ok: true,
    });
    expect(w.session.do({ type: "challengePlayer", playerId: 78 })).toEqual({
      ok: false,
      reason: "sameMap",
    });
    expect(w.session.do({ type: "acceptChallenge", playerId: 77 })).toEqual({
      ok: false,
      reason: "noDuel",
    });
    expect(w.sent()).toEqual(["GA90077"]);
    w.fake.sent.length = 0;
    w.emit("GA;900;77;38");
    expect(w.session.getState().duel).toEqual({ from: 77, to: 38 });
    expect(w.session.do({ type: "acceptChallenge", playerId: 77 })).toEqual({
      ok: true,
    });
    expect(w.session.do({ type: "refuseChallenge", playerId: 77 })).toEqual({
      ok: true,
    });
    expect(w.session.do({ type: "refuseChallenge", playerId: 80 })).toEqual({
      ok: false,
      reason: "noDuel",
    });
    expect(w.sent()).toEqual(["GA90177", "GA90277"]);
    // en pelea no se reta
    startDuel(w, 0);
    expect(w.session.do({ type: "challengePlayer", playerId: 39 })).toEqual({
      ok: false,
      reason: "fight",
    });
  });

  it("heroes: two sessions in a duel ack and pass independently", () => {
    const clock = createFakeClock(1000);
    const a = enterWorld({ id: "h1", clock });
    const b = enterWorld({ id: "h2", clock, characterId: 39, ownCell: 100 });
    startDuel(a, 0);
    startDuel(b, 1);
    expect(a.session.getState().fight?.myTeam).toBe(0);
    expect(b.session.getState().fight?.myTeam).toBe(1);
    expect(selectIsMyTurn(a.session.getState())).toBe(true);
    expect(selectIsMyTurn(b.session.getState())).toBe(false);
    expect(b.session.do({ type: "passTurn" })).toEqual({
      ok: false,
      reason: "notMyTurn",
    });

    // turno de 38: solo A acusa su movimiento y solo A pasa por su transporte
    for (const w of [a, b]) move1(w, 5, 38, 28, 42);
    expect(a.session.getState().pending.acks).toHaveLength(1);
    expect(b.session.getState().pending.acks).toHaveLength(0);
    expect(a.session.do({ type: "passTurn" })).toEqual({
      ok: true,
      queued: true,
    });
    clock.advance(5000);
    expect(a.sent()).toEqual(["GKK5", "Gt"]);
    expect(b.sent()).toEqual([]);

    // turno de 39: ahora B
    a.fake.sent.length = 0;
    for (const w of [a, b]) {
      w.emit("GTF38");
      w.emit("GTS39|30000|2");
    }
    for (const w of [a, b]) move1(w, 6, 39, 100, 85);
    expect(a.session.getState().pending.acks).toHaveLength(0);
    expect(b.session.getState().pending.acks).toHaveLength(1);
    expect(a.session.do({ type: "passTurn" })).toEqual({
      ok: false,
      reason: "notMyTurn",
    });
    expect(b.session.do({ type: "passTurn" })).toEqual({
      ok: true,
      queued: true,
    });
    clock.advance(5000);
    expect(b.sent()).toEqual(["GKK6", "Gt"]);
    expect(a.sent()).toEqual([]);
  });
});

// Evita dejar `packet` e `reduce` sin usar si cambian los arneses.
void packet;
void reduce;

describe("fight transmitting guard", () => {
  const transmitting = (s: SessionState): SessionState => ({
    ...s,
    pending: {
      ...s.pending,
      move: { ...s.pending.move, status: "transmitting", transmittedAt: 1000 },
    },
  });

  it("passTurn: queued while own move is transmitting", () => {
    const r = rig(transmitting(activeState()));
    const o = handleIntent(
      r.state(),
      { type: "passTurn" },
      r.clock.now(),
      lang,
    );
    expect(o.result).toEqual({ ok: true, queued: true });
    expect(o.effects).toEqual([]);
    r.set(o.state);
    expect(r.sent).toEqual([]);
    // El rechazo o el movimiento vuelven a `idle`: ahora sale el `Gt`.
    r.set({
      ...r.state(),
      pending: {
        ...r.state().pending,
        move: { ...r.state().pending.move, status: "idle" },
      },
    });
    expect(r.sent).toEqual([out.fight.pass()]);
    r.stop();
  });

  it("weaponAttack: busy while own move is transmitting", () => {
    expectRefused(
      transmitting(activeState()),
      { type: "weaponAttack", cell: 57 },
      "busy",
    );
  });

  it("fightSwap: refuses a swap with oneself", () => {
    expectRefused(
      placementState(),
      { type: "fightSwap", fighterId: OWN_ID },
      "notAlly",
    );
  });
});

describe("fight options (sprint 47, H20)", () => {
  it("fightOption sends fN and Go of my team updates the options", () => {
    const s = activeState({ phase: "placement" });
    const sent = handleIntent(s, { type: "fightOption", option: "lock" }, 0);
    expect(sent.effects).toEqual([{ type: "send", line: "fN" }]);
    const noParty = handleIntent(
      s,
      { type: "fightOption", option: "partyOnly" },
      0,
    );
    expect(noParty.result).toEqual({ ok: false, reason: "invalid" });
    const locked = reduce(s, packet(`Go+A${OWN_ID}`, true), 0);
    expect(locked.fight?.options.lock).toBe(true);
    // Otro equipo: no cambia mis opciones, salvo los espectadores, que son de toda la pelea.
    const other = reduce(s, packet("Go+A-1", true), 0);
    expect(other.fight?.options.lock).toBe(false);
    const spect = reduce(s, packet("Go-S-1", true), 0);
    expect(spect.fight?.options.spectators).toBe(false);
  });
});

describe("map fights (sprint 47, H18)", () => {
  it("listFights and joinFight need the world without a fight and a known fight", () => {
    const world = { ...activeState(), fight: null };
    expect(handleIntent(world, { type: "listFights" }, 0).effects).toEqual([
      { type: "send", line: "fL" },
    ]);
    const unknown = handleIntent(world, { type: "joinFight", fightId: 3 }, 0);
    expect(unknown.result).toEqual({ ok: false, reason: "notFound" });
    const listed = reduce(world, packet("fL3;-1;0,1;1,0,2"), 0);
    const spect = handleIntent(listed, { type: "joinFight", fightId: 3 }, 0);
    expect(spect.effects).toEqual([{ type: "send", line: "GA9033" }]);
    const join = handleIntent(
      listed,
      { type: "joinFight", fightId: 3, leaderId: 38 },
      0,
    );
    expect(join.effects).toEqual([{ type: "send", line: "GA9033;38" }]);
    const inFight = handleIntent(activeState(), { type: "listFights" }, 0);
    expect(inFight.result).toEqual({ ok: false, reason: "fight" });
  });
});

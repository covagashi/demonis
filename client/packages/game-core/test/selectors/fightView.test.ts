/**
 * Selectores de presentación de la pelea (sprint 18, T2): colocación, línea de turnos, barra de
 * hechizos, previsualizaciones, comandos de efectos, mensajes y resultado. Los estados parten del
 * mapa 10000 (personaje 38) como los del sprint 17; los de `fightFxCommands`, `fightLogLines` y
 * `selectFightResultView` también se contrastan con el duelo grabado `fight-duel.jsonl`.
 */

import type { ActorWire, FightResult } from "@dc/protocol";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "../../src/actors/types";
import type { LangData } from "../../src/lang/types";
import { cellToXY, zoneCells } from "../../src/rules";
import { selectSpellCast } from "../../src/selectors/fight";
import { fightFxCommands } from "../../src/selectors/fightFx";
import { fightLogLines } from "../../src/selectors/fightLog";
import { selectFightResultView } from "../../src/selectors/fightResult";
import {
  selectMovePreview,
  selectPlacementView,
  selectSpellBar,
  selectSpellPreview,
  selectTimeline,
  selectTurnDurationMs,
  selectTurnRemainingMs,
} from "../../src/selectors/fightView";
import { withModernSpells } from "../../src/spells/spellInfo";
import type {
  FightAction,
  FightEvent,
  FighterState,
  FightMarker,
  FightState,
} from "../../src/state/fight";
import type { SessionState } from "../../src/state/types";
import type { FxCommand } from "../../src/world/types";
import { fighterMonster, fighterPlayer, gfxField } from "../actors/wires";
import { makeFight, makeFighter } from "../helpers";
import { enterWorld, OWN_ID } from "../movement/harness";
import { parseRecords, runFightScenario } from "../scenarios/fightRecords";

const W = 15;
const CELL_COUNT = 479;
/** Celda propia en las pruebas de alcance: vecinas 70, 69, 40 y 41 caminables en el mapa 10000. */
const ME_CELL = 55;
const ALLY = 39;
const FOE = -1;

/** Grado del lang: índices 2 PA, 3-4 PO, 7 línea, 8 LdV, 9 libre, 10 PO mod., 12-14 límites, 15 zonas. */
function row(o: {
  ap: number;
  poMin: number;
  poMax: number;
  line?: boolean;
  los?: boolean;
  perTurn?: number;
  interval?: number;
  zones?: string;
  req?: number[];
}): unknown[] {
  return [
    [],
    [],
    o.ap,
    o.poMin,
    o.poMax,
    40,
    100,
    o.line ?? false,
    o.los ?? false,
    false,
    false,
    0,
    o.perTurn ?? 0,
    0,
    o.interval ?? 0,
    o.zones ?? "Pa",
    o.req ?? [],
    [],
    1,
  ];
}

const LANG: LangData = {
  spells: {
    S: {
      "141": {
        n: "Presión",
        l1: row({ ap: 5, poMin: 1, poMax: 2, los: true, zones: "PaPa" }),
      },
      "161": { n: "Círculo", l1: row({ ap: 4, poMin: 1, poMax: 3 }) },
      "92": {
        n: "Línea",
        l1: row({ ap: 4, poMin: 1, poMax: 4, line: true }),
      },
      "310": { n: "Todo el mapa", l1: row({ ap: 3, poMin: 0, poMax: 63 }) },
      "320": {
        n: "Explosión",
        l1: row({ ap: 4, poMin: 1, poMax: 5, zones: "CbPa" }),
      },
      "200": {
        n: "Sacrificio",
        l1: row({ ap: 2, poMin: 0, poMax: 10, perTurn: 1, interval: 3 }),
      },
      "210": {
        n: "Furia",
        l1: row({ ap: 2, poMin: 0, poMax: 10, req: [10] }),
      },
    },
  },
  monsters: { M: { "200": { n: "Larva Azul", g1: { l: 2 }, g2: { l: 5 } } } },
  items: { I: { u: { "700": { n: "Pan" }, "701": { n: "Madera" } } } },
  states: { ST: { "3": { n: "Pesado" } } },
  names: { NF: { f: { "1": "Ana" }, n: { "1": "López" } } },
  lang: {
    LOST_LP: "<b>%1</b> pierde <b>%2</b> PV",
    WIN_LP: "%1 recupera %2 PV",
    LOST_AP: "%1 pierde %2 PA",
    DIE: "%1 ha muerto",
    HAS_LAUNCH_SPELL: "%1 lanza %2",
  },
};

function actor(id: number, wire: ActorWire): Actor {
  return {
    id,
    cell: 0,
    dir: 1,
    kind: wire.type,
    wire,
    addedSeq: id,
    movement: null,
    anim: null,
  } as unknown as Actor;
}

const TURN = {
  actorId: OWN_ID,
  total: 1,
  startedAt: 1000,
  durationMs: 30000,
  passive: false,
};

interface Setup {
  fight?: Partial<FightState>;
  me?: Partial<FighterState>;
  foe?: Partial<FighterState> | null;
  ally?: Partial<FighterState> | null;
  spells?: number[];
}

/** Pelea activa: yo en `ME_CELL` con 6 PA y 3 PM, un monstruo en 100 y mi turno. */
function active(o: Setup = {}): SessionState {
  const base = enterWorld().session.getState();
  const fighters = new Map<number, FighterState>([
    [OWN_ID, makeFighter(OWN_ID, { cell: ME_CELL, ap: 6, mp: 3, ...o.me })],
  ]);
  if (o.foe !== null) {
    fighters.set(
      FOE,
      makeFighter(FOE, {
        team: 1,
        kind: "monster",
        cell: 100,
        hp: 30,
        ...o.foe,
      }),
    );
  }
  if (o.ally) fighters.set(ALLY, makeFighter(ALLY, o.ally));
  const ids = [...fighters.keys()];
  const spells = o.spells ?? [141];
  return {
    ...base,
    actors: new Map([
      [
        OWN_ID,
        actor(
          OWN_ID,
          fighterPlayer({ id: OWN_ID, name: "Dcuno", level: 8, classId: 8 }),
        ),
      ],
      [FOE, actor(FOE, fighterMonster({ id: FOE, templateId: 200, grade: 2 }))],
      [ALLY, actor(ALLY, fighterPlayer({ id: ALLY, name: "Dcdos", level: 1 }))],
    ]),
    spells: {
      byId: new Map(spells.map((id) => [id, { id, level: 1 }])),
      shortcuts: new Map(spells.map((id, i) => [i + 1, id])),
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
      fighters,
      turnOrder: ids,
      turn: TURN,
      ...o.fight,
    }),
  };
}

const fightOf = (s: SessionState): FightState => s.fight as FightState;

function withFight(s: SessionState, over: Partial<FightState>): SessionState {
  return { ...s, fight: { ...fightOf(s), ...over } };
}

describe("selectPlacementView", () => {
  it("selectPlacementView: free cells of my team", () => {
    const s = withFight(
      active({
        ally: { cell: 42, ready: true },
        me: { cell: 28 },
        fight: { phase: "placement", turn: null, turnOrder: [] },
      }),
      {
        placementEndsAt: 9000,
        challenges: [
          { type: 1, targetId: null, xpBonus: 10, dropBonus: 0, status: "ok" },
        ],
      },
    );
    const view = selectPlacementView(s);
    expect(view.myTeam).toBe(0);
    expect(view.cells).toEqual([
      [28, 42, 57],
      [100, 101],
    ]);
    // 28 (yo) y 42 (aliado) ocupadas: solo queda 57.
    expect(view.free).toEqual([57]);
    expect([...view.ready]).toEqual([ALLY]);
    expect(view.endsAt).toBe(9000);
    expect(view.canReady).toBe(true);
    expect(view.challenges).toHaveLength(1);

    // Un muerto no ocupa su celda; el enemigo en 100 no cuenta para mi equipo.
    const dead = withFight(s, {
      fighters: new Map(fightOf(s).fighters).set(
        ALLY,
        makeFighter(ALLY, { cell: 42, dead: true }),
      ),
    });
    expect(selectPlacementView(dead).free).toEqual([42, 57]);

    // Equipo 1: 100 la ocupa el monstruo, queda 101.
    const team1 = withFight(s, { myTeam: 1 });
    expect(selectPlacementView(team1).free).toEqual([101]);

    // Espectador, otra fase y sin pelea: no se puede dar a «Listo».
    expect(
      selectPlacementView(withFight(s, { spectator: true })).canReady,
    ).toBe(false);
    expect(
      selectPlacementView(withFight(s, { phase: "active" })).canReady,
    ).toBe(false);
    const none = selectPlacementView({ ...s, fight: null });
    expect(none.myTeam).toBeNull();
    expect(none.free).toEqual([]);
    expect(none.canReady).toBe(false);
  });
});

describe("selectTimeline", () => {
  it("selectTimeline: a modern class gets its Demonis portrait", () => {
    const base = active({
      ally: { cell: 42 },
      fight: { turnOrder: [OWN_ID, ALLY] },
    });
    const actors = new Map(base.actors);
    actors.set(
      ALLY,
      actor(
        ALLY,
        fighterPlayer({
          id: ALLY,
          name: "Forja",
          classId: 27,
          gfx: gfxField(31405),
        }),
      ),
    );
    const rows = selectTimeline({ ...base, actors }, LANG);
    expect(rows.find((r) => r.id === ALLY)?.portraitPath).toBe(
      "demonis/images/personnage/portraits/portrait-forgelance.webp",
    );
  });

  it("selectTimeline: order hp and current", () => {
    const s = active({
      me: { hp: 76, hpMax: 85 },
      foe: { hp: 30, hpMax: null },
      ally: { cell: 42, hp: 10, hpMax: 50 },
      fight: {
        turnOrder: [FOE, OWN_ID, ALLY],
        turn: { ...TURN, actorId: FOE },
        summons: { count: 1, max: 1, controllable: [ALLY] },
      },
    });
    const rows = selectTimeline(s, LANG);
    expect(rows.map((r) => r.id)).toEqual([FOE, OWN_ID, ALLY]);
    expect(rows.map((r) => r.name)).toEqual(["Larva Azul", "Dcuno", "Dcdos"]);
    // Nivel del monstruo = nivel de su grado (`g2`).
    expect(rows.map((r) => r.level)).toEqual([5, 8, 1]);
    expect(rows.map((r) => r.team)).toEqual([1, 0, 0]);
    expect(rows.map((r) => [r.hp, r.hpMax])).toEqual([
      [30, 30],
      [76, 85],
      [10, 50],
    ]);
    expect(rows.map((r) => r.current)).toEqual([true, false, false]);
    expect(rows.map((r) => r.isPlayed)).toEqual([false, true, false]);
    expect(rows.map((r) => r.controllable)).toEqual([false, true, true]);
    expect(rows.map((r) => r.kind)).toEqual(["monster", "player", "player"]);
    expect(rows[0]?.gfxId).toBe(1501);
    expect(rows.every((r) => !r.hidden)).toBe(true);
    // Retrato de todos: cabeza de clase clásica y retrato del bestiario del monstruo.
    expect(rows.map((r) => r.portraitPath)).toEqual([
      "demonis/bestiary/portraits/1501.webp",
      "artworks/mini/11.webp",
      "artworks/mini/11.webp",
    ]);

    // Reloj del turno: 30000 ms desde 1000.
    expect(selectTurnRemainingMs(s, 11000)).toBe(20000);
    expect(selectTurnRemainingMs(s, 31000)).toBe(0);
    expect(selectTurnRemainingMs(s, 99000)).toBe(0);
    expect(
      selectTurnRemainingMs(withFight(s, { turn: null }), 5000),
    ).toBeNull();
    expect(selectTurnRemainingMs({ ...s, fight: null }, 5000)).toBeNull();
  });

  it("selectTurnDurationMs: clamps the turn to 60000 ms", () => {
    // `GTS<id>|1662832157` (sprint 17, `docs/backlog.md`): duración absurda del servidor.
    const s = withFight(active(), {
      turn: {
        actorId: OWN_ID,
        total: 1,
        startedAt: 1000,
        durationMs: 1662832157,
        passive: false,
      },
    });
    expect(selectTurnDurationMs(s)).toBe(60000);
    expect(selectTurnRemainingMs(s, 1000)).toBe(60000);
    expect(selectTurnRemainingMs(s, 31000)).toBe(30000);
    const normal = withFight(s, {
      turn: {
        actorId: OWN_ID,
        total: 1,
        startedAt: 0,
        durationMs: 30000,
        passive: false,
      },
    });
    expect(selectTurnDurationMs(normal)).toBe(30000);
    expect(selectTurnDurationMs(withFight(s, { turn: null }))).toBeNull();
  });

  it("selectTimeline: hides dead keeps hidden as unknown", () => {
    const s = withFight(
      active({
        foe: { hp: 30, hpMax: 40, hidden: true },
        ally: { cell: 42, hp: 0, dead: true },
        me: { hp: 76, hpMax: 85 },
      }),
      { turnOrder: [OWN_ID, FOE, ALLY, 555] },
    );
    const rows = selectTimeline(s, LANG);
    // El muerto sale de la línea y el id sin luchador se ignora.
    expect(rows.map((r) => r.id)).toEqual([OWN_ID, FOE]);
    const foe = rows[1];
    expect(foe?.hidden).toBe(true);
    // El invisible sigue en su sitio del orden pero sin enseñar la vida.
    expect(foe?.hp).toBeNull();
    expect(foe?.hpMax).toBeNull();
    expect(rows[0]?.hp).toBe(76);
  });
});

describe("selectSpellBar", () => {
  const availability = (s: SessionState): Record<number, string> =>
    Object.fromEntries(
      selectSpellBar(s, LANG, 5000).map((e) => [e.spellId, e.availability]),
    );

  it("selectSpellBar: availability reasons", () => {
    const spells = [141, 200, 210];
    const s = active({ spells });
    const entries = selectSpellBar(s, LANG, 5000);
    expect(entries.map((e) => e.spellId)).toEqual([141, 200, 210]);
    expect(entries[0]).toEqual({
      spellId: 141,
      level: 1,
      position: 1,
      name: "Presión",
      iconRef: 141,
      availability: "ok",
      cooldownTurns: 0,
    });
    // 210 exige el estado 10 y yo no lo tengo.
    expect(availability(s)).toEqual({ 141: "ok", 200: "ok", 210: "state" });
    expect(
      availability(active({ spells, me: { states: new Set([10]) } })),
    ).toEqual({ 141: "ok", 200: "ok", 210: "ok" });

    // 141 cuesta 5 PA.
    expect(availability(active({ spells, me: { ap: 4 } }))[141]).toBe("ap");

    // Turno ajeno: nada se puede usar.
    const other = active({
      spells,
      fight: { turn: { ...TURN, actorId: FOE } },
    });
    expect(Object.values(availability(other))).toEqual([
      "notMyTurn",
      "notMyTurn",
      "notMyTurn",
    ]);

    // Un lanzamiento en este turno agota el límite de 200; el intervalo de 3 turnos lo enfría.
    const casts = (over: {
      perTurn?: [number, number][];
      lastCast?: [number, number][];
      cooldowns?: [number, number][];
      ownTurns?: number;
    }) =>
      active({
        spells,
        fight: {
          spellCasts: new Map([
            [
              OWN_ID,
              {
                perTurn: new Map(over.perTurn ?? []),
                perTarget: new Map(),
                cooldowns: new Map(over.cooldowns ?? []),
                lastCast: new Map(over.lastCast ?? []),
                ownTurns: over.ownTurns ?? 1,
              },
            ],
          ]),
        },
      });
    expect(availability(casts({ perTurn: [[200, 1]] }))[200]).toBe("perTurn");
    const cooling = selectSpellBar(
      casts({ cooldowns: [[200, 2]] }),
      LANG,
      5000,
    ).find((e) => e.spellId === 200);
    expect(cooling?.availability).toBe("cooldown");
    expect(cooling?.cooldownTurns).toBe(2);
    // Intervalo del lang: lanzado en el turno propio 1, ahora van 2: faltan 3 - 1 = 2.
    const byInterval = selectSpellBar(
      casts({ lastCast: [[200, 1]], ownTurns: 2 }),
      LANG,
      5000,
    ).find((e) => e.spellId === 200);
    expect(byInterval?.availability).toBe("cooldown");
    expect(byInterval?.cooldownTurns).toBe(2);
  });

  it("selectSpellBar: follows controlled entity spells", () => {
    // Durante el control de una invocación (-5) `SL` trae sus hechizos y `As` sus PA.
    const summon = makeFighter(-5, {
      team: 0,
      cell: 40,
      ap: 3,
      mp: 2,
      summonedBy: OWN_ID,
    });
    const base = active({ spells: [161, 310] });
    const fighters = new Map(fightOf(base).fighters).set(-5, summon);
    const s = withFight(base, {
      fighters,
      controlledId: -5,
      turn: { ...TURN, actorId: -5 },
      turnOrder: [OWN_ID, -5, FOE],
      spellCasts: new Map([
        [
          -5,
          {
            perTurn: new Map(),
            perTarget: new Map(),
            cooldowns: new Map([[310, 1]]),
            lastCast: new Map(),
            ownTurns: 1,
          },
        ],
      ]),
    });
    const entries = selectSpellBar(s, LANG, 5000);
    expect(entries.map((e) => e.spellId)).toEqual([161, 310]);
    // 161 cuesta 4 PA y la invocación tiene 3: el PA es el de la entidad jugada, no el mío (6).
    expect(entries.map((e) => e.availability)).toEqual(["ap", "cooldown"]);
    expect(entries[1]?.cooldownTurns).toBe(1);
    // Mi turno no cuenta: sin el control, el mismo estado no es mi turno.
    const mine = withFight(s, { controlledId: null });
    expect(selectSpellBar(mine, LANG, 5000).map((e) => e.availability)).toEqual(
      ["notMyTurn", "notMyTurn"],
    );
  });
});

/** Distancia Manhattan en coordenadas lógicas, escrita aparte de la del núcleo. */
function manhattan(a: number, b: number): number {
  const pa = cellToXY(a, W);
  const pb = cellToXY(b, W);
  return Math.abs(pa.x - pb.x) + Math.abs(pa.y - pb.y);
}

const allCells = [...Array(CELL_COUNT).keys()];

/**
 * Hechizos modernos tal como los trae el loader: la fila lleva `false` en línea (`row[7]`) y no
 * dice nada de la diagonal; las reglas del servidor están en `ModernPortalCastData.java`.
 */
function modernLang(): LangData {
  const rank = (ap: number, max: number) => ({
    rank: 1,
    minLevel: 1,
    ap,
    rangeMin: 1,
    rangeMax: max,
    effects: [],
    criticalEffects: [],
    row: [
      [],
      [],
      ap,
      1,
      max,
      10,
      0,
      false,
      false,
      false,
      false,
      27,
      2,
      0,
      0,
      "Pa",
      [],
      [],
      1,
    ],
  });
  return withModernSpells(LANG, {
    schema: 1,
    classes: {},
    spells: {
      // Trident de la Mer: `line: true` en el servidor.
      "27041": {
        classId: 27,
        order: 0,
        name: "Trident",
        description: "",
        icon: "",
        ranks: [rank(3, 6)],
      },
      // Solo diagonal: `diagonal: true, line: false`.
      "21013": {
        classId: 21,
        order: 0,
        name: "Diagonal",
        description: "",
        icon: "",
        ranks: [rank(3, 6)],
      },
    },
  });
}

describe("selectSpellPreview", () => {
  it("selectSpellPreview: a modern spell with line:true only offers cells in line", () => {
    const lang = modernLang();
    const s = active({ spells: [27041] });
    const me = cellToXY(ME_CELL, W);
    const preview = selectSpellPreview(s, lang, 27041, null);
    expect(preview.rangeCells.length).toBeGreaterThan(0);
    for (const c of preview.rangeCells) {
      const p = cellToXY(c, W);
      expect(p.x === me.x || p.y === me.y).toBe(true);
    }
    // 84 está en diagonal: el servidor contesta «no es en línea recta» (Fight.java:3524-3537).
    expect(preview.rangeCells).not.toContain(84);
    expect(preview.allowedCells).not.toContain(84);
    const hover = selectSpellPreview(s, lang, 27041, 84);
    expect(hover.canCast).toBe(false);
    expect(hover.reason).toBe("line");
  });

  it("selectSpellPreview: a diagonal-only modern spell offers the diagonals", () => {
    const lang = modernLang();
    const s = active({ spells: [21013] });
    const me = cellToXY(ME_CELL, W);
    const preview = selectSpellPreview(s, lang, 21013, null);
    expect(preview.rangeCells.length).toBeGreaterThan(0);
    for (const c of preview.rangeCells) {
      const p = cellToXY(c, W);
      expect(Math.abs(p.x - me.x)).toBe(Math.abs(p.y - me.y));
    }
    // 84 = (x+1, y+1): diagonal a distancia 1 en coordenadas (ModernCastPolicy.java:58-62).
    expect(preview.rangeCells).toContain(84);
    expect(preview.rangeCells).not.toContain(85);
  });

  it("selectSpellPreview: range circle and line shape", () => {
    const s = active({ spells: [161, 92] });
    const circle = selectSpellPreview(s, LANG, 161, null);
    expect([...circle.rangeCells].sort((a, b) => a - b)).toEqual(
      allCells.filter((c) => {
        const d = manhattan(ME_CELL, c);
        return d >= 1 && d <= 3;
      }),
    );
    expect(circle.rangeCells).toEqual(
      expect.arrayContaining([70, 85, 100, 69, 40, 41]),
    );
    expect(circle.rangeCells).not.toContain(ME_CELL);
    expect(circle.zoneCells).toEqual([]);
    expect(circle.canCast).toBe(false);
    expect(circle.reason).toBeNull();

    // Solo en línea: celdas con la misma x o la misma y que el lanzador.
    const line = selectSpellPreview(s, LANG, 92, null);
    const me = cellToXY(ME_CELL, W);
    expect([...line.rangeCells].sort((a, b) => a - b)).toEqual(
      allCells.filter((c) => {
        const p = cellToXY(c, W);
        const d = manhattan(ME_CELL, c);
        return d >= 1 && d <= 4 && (p.x === me.x || p.y === me.y);
      }),
    );
    // 84 está en diagonal (x+1, y+1): dentro del círculo, fuera de la línea.
    expect(circle.rangeCells).toContain(84);
    expect(line.rangeCells).not.toContain(84);
    expect(line.rangeCells).toContain(85);

    // Permitidas = las de alcance que pasan `checkSpellCast` (V4).
    const foeNear = active({ spells: [141], foe: { cell: 70 } });
    const los = selectSpellPreview(foeNear, LANG, 141, null);
    expect(los.allowedCells).toEqual(
      los.rangeCells.filter((c) => selectSpellCast(foeNear, LANG, 141, c).ok),
    );
    // El monstruo en 70 tapa la línea de visión hacia 85 (misma línea, un paso más allá).
    expect(los.rangeCells).toContain(85);
    expect(los.allowedCells).not.toContain(85);
    expect(los.allowedCells).toContain(69);
    expect(los.allowedCells.length).toBeLessThan(los.rangeCells.length);
  });

  it("selectSpellPreview: zone only where castable", () => {
    const s = active({ spells: [320] });
    // 70 está a 1 paso, libre y caminable: la zona `Cb` (círculo de radio 1) en 70.
    const ok = selectSpellPreview(s, LANG, 320, 70);
    expect(ok.canCast).toBe(true);
    expect(ok.reason).toBeNull();
    expect([...ok.zoneCells].sort((a, b) => a - b)).toEqual(
      [...zoneCells("Cb", 70, ME_CELL, W, 17)].sort((a, b) => a - b),
    );
    expect(ok.zoneCells).toContain(70);
    expect(ok.zoneCells.length).toBeGreaterThan(1);

    // Fuera de alcance: sin zona y con el motivo del núcleo.
    const far = selectSpellPreview(s, LANG, 320, 150);
    expect(far.canCast).toBe(false);
    expect(far.reason).toBe("range");
    expect(far.zoneCells).toEqual([]);

    // En alcance pero en una celda no caminable (movimiento 0): `walkable`.
    const wall = selectSpellPreview(s, LANG, 320, 43);
    expect(wall.rangeCells).toContain(43);
    expect(wall.canCast).toBe(false);
    expect(wall.reason).toBe("walkable");
    expect(wall.zoneCells).toEqual([]);

    // Sin PA no se puede lanzar en ninguna parte.
    const noAp = selectSpellPreview(
      active({ spells: [320], me: { ap: 1 } }),
      LANG,
      320,
      70,
    );
    expect(noAp.reason).toBe("ap");
    expect(noAp.zoneCells).toEqual([]);

    // Arma: alcance 1 a 1, zona de una celda.
    const weapon = selectSpellPreview(s, LANG, "weapon", 70);
    expect([...weapon.rangeCells].sort((a, b) => a - b)).toEqual([
      40, 41, 69, 70,
    ]);
    expect(weapon.canCast).toBe(true);
    expect(weapon.zoneCells).toEqual([70]);
    const weaponFar = selectSpellPreview(s, LANG, "weapon", 85);
    expect(weaponFar.canCast).toBe(false);
    expect(weaponFar.reason).toBe("range");
    expect(weaponFar.zoneCells).toEqual([]);
    const weaponOther = selectSpellPreview(
      active({ fight: { turn: { ...TURN, actorId: FOE } } }),
      LANG,
      "weapon",
      70,
    );
    expect(weaponOther.reason).toBe("notMyTurn");
  });

  it("selectSpellPreview: poMax 63 covers map", () => {
    const s = active({ spells: [310] });
    const p = selectSpellPreview(s, LANG, 310, 85);
    // poMin 0: hasta la celda propia; el mapa 10000 tiene 479 celdas.
    expect(p.rangeCells).toHaveLength(CELL_COUNT);
    expect(new Set(p.rangeCells).size).toBe(CELL_COUNT);
    expect(p.allowedCells).toEqual(
      p.rangeCells.filter((c) => selectSpellCast(s, LANG, 310, c).ok),
    );
    expect(p.allowedCells.length).toBeGreaterThan(0);
    expect(p.allowedCells.length).toBeLessThan(CELL_COUNT);
    expect(p.canCast).toBe(true);
    expect(p.zoneCells).toEqual([85]);
  });
});

describe("selectMovePreview", () => {
  it("selectMovePreview: reach path and tackle stop", () => {
    // Enemigo en 84: tacla desde 70 (vecina de 84), no desde la celda de salida 55.
    const s = active({ foe: { cell: 84 } });
    const p = selectMovePreview(s, 85);
    expect(p.reach.get(70)).toBe(1);
    expect(p.reach.get(85)).toBe(2);
    expect(p.reach.has(ME_CELL)).toBe(false);
    expect(p.reach.has(84)).toBe(false);
    // Con 3 PM no se llega a cuatro pasos.
    expect([...p.reach.values()].every((n) => n >= 1 && n <= 3)).toBe(true);
    expect(p.path).toEqual([70, 85]);
    expect(p.tackleRisk).toBe(false);
    expect(p.stopsAt).toBe(70);

    // Sin enemigos cerca de la ruta: no corta.
    const far = selectMovePreview(active(), 85);
    expect(far.path).toEqual([70, 85]);
    expect(far.stopsAt).toBeNull();
    expect(far.tackleRisk).toBe(false);

    // Enemigo pegado a la celda de salida: riesgo de placaje.
    const near = active({ foe: { cell: 69 } });
    expect(selectMovePreview(near, 85).tackleRisk).toBe(true);

    // Sin celda bajo el ratón o inalcanzable: sin camino.
    expect(selectMovePreview(s, null).path).toBeNull();
    expect(selectMovePreview(s, null).stopsAt).toBeNull();
    expect(selectMovePreview(s, 150).path).toBeNull();
    expect(selectMovePreview(s, 150).stopsAt).toBeNull();

    // Turno ajeno: nada alcanzable.
    const other = active({ fight: { turn: { ...TURN, actorId: FOE } } });
    const none = selectMovePreview(other, 85);
    expect(none.reach.size).toBe(0);
    expect(none.path).toBeNull();
  });
});

const ev = (
  seq: number,
  actorId: number | null,
  action: FightAction | FightMarker,
): FightEvent => ({ seq, at: seq * 10, actorId, action });

describe("fightFxCommands", () => {
  const s = active();
  const run = (
    action: FightAction | FightMarker,
    actorId: number | null = OWN_ID,
  ): FxCommand[] => fightFxCommands([ev(1, actorId, action)], s, LANG);

  it("fightFxCommands: table", () => {
    const spell = (anim: Extract<FightAction, { t: "spell" }>["anim"]) =>
      run({
        t: "spell",
        spellId: 141,
        cell: 70,
        gfx: 806,
        level: 1,
        visualType: 21,
        anim,
        front: true,
      });
    const base = {
      kind: "spell",
      casterId: OWN_ID,
      casterCell: ME_CELL,
      cell: 70,
      gfx: "806",
      level: 1,
      displayType: 21,
      inFront: true,
    };
    expect(spell({ kind: "names", names: ["anim2"] })).toEqual([
      { ...base, casterAnim: "anim2" },
    ]);
    expect(spell({ kind: "names", names: ["anim2", "anim3"] })).toEqual([
      { ...base, casterAnim: ["anim2", "anim3"] },
    ]);
    expect(spell({ kind: "none" })).toEqual([{ ...base, casterAnim: null }]);
    expect(spell({ kind: "noneWithEffect" })).toEqual([
      { ...base, casterAnim: null },
    ]);

    expect(
      run({
        t: "visual",
        type: 208,
        cell: 85,
        gfx: 900,
        visualType: 11,
        anim: "0",
        level: 2,
      }),
    ).toEqual([
      {
        kind: "visual",
        casterId: OWN_ID,
        cell: 85,
        gfx: "900",
        level: 2,
        displayType: 11,
      },
    ]);

    expect(run({ t: "weapon", cell: 70 })).toEqual([
      { kind: "casterAnim", actorId: OWN_ID, anim: "anim1", blockMs: 600 },
    ]);

    const lp = (delta: number) =>
      run({ t: "lp", type: 100, targetId: FOE, delta, element: 1 });
    expect(lp(-12)).toEqual([
      { kind: "points", actorId: FOE, text: " -12", style: "damage" },
    ]);
    expect(lp(8)).toEqual([
      { kind: "points", actorId: FOE, text: "+8", style: "heal" },
    ]);
    expect(lp(0)).toEqual([]);

    expect(run({ t: "ap", type: 101, targetId: OWN_ID, delta: -2 })).toEqual([
      { kind: "points", actorId: OWN_ID, text: " -2", style: "ap" },
    ]);
    expect(run({ t: "ap", type: 111, targetId: OWN_ID, delta: 1 })).toEqual([
      { kind: "points", actorId: OWN_ID, text: "+1", style: "ap" },
    ]);
    expect(run({ t: "mp", type: 127, targetId: FOE, delta: -1 })).toEqual([
      { kind: "points", actorId: FOE, text: " -1", style: "mp" },
    ]);

    expect(run({ t: "die", targetId: FOE })).toEqual([
      { kind: "casterAnim", actorId: FOE, anim: "die", blockMs: 1500 },
      { kind: "remove", actorId: FOE },
    ]);
    expect(run({ t: "tackle" })).toEqual([
      { kind: "casterAnim", actorId: OWN_ID, anim: "hit", blockMs: 0 },
    ]);

    expect(run({ t: "critical", weapon: false, raw: "" })).toEqual([
      {
        kind: "extraClip",
        actorId: OWN_ID,
        clip: "critical",
        durationMs: 5000,
      },
    ]);
    const miss = [
      {
        kind: "bubble",
        actorId: OWN_ID,
        text: "¡Fallo crítico!",
        durationMs: 2000,
      },
    ];
    expect(run({ t: "criticalFail", spellId: 141 })).toEqual(miss);
    expect(run({ t: "weaponFail" })).toEqual(miss);

    expect(run({ t: "slide", targetId: FOE, cell: 115 })).toEqual([
      { kind: "slide", actorId: FOE, cell: 115 },
    ]);
    expect(run({ t: "teleport", targetId: OWN_ID, cell: 28 })).toEqual([
      { kind: "teleport", actorId: OWN_ID, cell: 28 },
    ]);

    // Solo van al registro del chat.
    const silent: (FightAction | FightMarker)[] = [
      { t: "state", targetId: OWN_ID, stateId: 3, on: true },
      { t: "buff", type: 112, targetId: OWN_ID, value: 5, turns: 2 },
      { t: "message", type: 105, targetId: OWN_ID, values: ["4"] },
      { t: "trap", spellId: 1, cell: 70, gfx: 1, level: 1, casterId: FOE },
      { t: "glyph", spellId: 1, cell: 70, gfx: 1, level: 1, casterId: FOE },
      { t: "dodgeAp", targetId: OWN_ID, value: 2 },
      { t: "dodgeMp", targetId: OWN_ID, value: 1 },
      { t: "move", path: "ab" },
      { t: "start" },
      { t: "turnEnd", id: OWN_ID },
      { t: "end" },
    ];
    for (const action of silent) expect(run(action)).toEqual([]);

    // El turno de un personaje enseña el clip de turno (provisional, 1000 ms); el de un monstruo no.
    expect(run({ t: "turnStart", id: OWN_ID, serial: 1 })).toEqual([
      { kind: "extraClip", actorId: OWN_ID, clip: "turn", durationMs: 1000 },
    ]);
    expect(run({ t: "turnStart", id: FOE, serial: 2 }, FOE)).toEqual([]);

    // Varios eventos: en orden y cada uno aislado de los vecinos.
    const many = fightFxCommands(
      [
        ev(1, OWN_ID, { t: "weapon", cell: 70 }),
        ev(2, OWN_ID, {
          t: "lp",
          type: 100,
          targetId: FOE,
          delta: -3,
          element: 1,
        }),
        ev(3, FOE, { t: "die", targetId: FOE }),
      ],
      s,
      LANG,
    );
    expect(many.map((c) => c.kind)).toEqual([
      "casterAnim",
      "points",
      "casterAnim",
      "remove",
    ]);
  });

  it("fightFxCommands: used ap mp make no points", () => {
    // 102 (PA gastados) y 129 (PM gastados) no enseñan número, igual que el Flash.
    expect(run({ t: "ap", type: 102, targetId: OWN_ID, delta: -5 })).toEqual(
      [],
    );
    expect(run({ t: "ap", type: 102, targetId: OWN_ID, delta: 0 })).toEqual([]);
    expect(run({ t: "mp", type: 129, targetId: OWN_ID, delta: -1 })).toEqual(
      [],
    );
    // Un cambio de PA o PM de otro tipo sí, y con delta 0 no.
    for (const type of [101, 111, 120, 168] as const) {
      expect(run({ t: "ap", type, targetId: OWN_ID, delta: -1 })).toHaveLength(
        1,
      );
    }
    for (const type of [127, 128, 78, 169] as const) {
      expect(run({ t: "mp", type, targetId: OWN_ID, delta: -1 })).toHaveLength(
        1,
      );
    }
    expect(run({ t: "ap", type: 101, targetId: OWN_ID, delta: 0 })).toEqual([]);
  });
});

describe("fightLogLines", () => {
  const s = active();
  const texts = (
    action: FightAction | FightMarker,
    actorId: number | null = OWN_ID,
    lang: LangData = LANG,
  ): string[] =>
    fightLogLines([ev(7, actorId, action)], s, lang).map((l) =>
      l.parts.map((p) => ("v" in p ? p.v : "")).join(""),
    );

  it("fightLogLines: spanish lang keys", () => {
    // Con la clave en el lang, manda el texto del lang con %1 y %2 resueltos.
    expect(
      texts({ t: "lp", type: 100, targetId: FOE, delta: -12, element: 1 }),
    ).toEqual(["Larva Azul pierde 12 PV"]);
    expect(
      texts({ t: "lp", type: 108, targetId: OWN_ID, delta: 8, element: null }),
    ).toEqual(["Dcuno recupera 8 PV"]);
    expect(
      texts({ t: "lp", type: 100, targetId: FOE, delta: 0, element: 1 }),
    ).toEqual([]);
    expect(texts({ t: "ap", type: 101, targetId: OWN_ID, delta: -2 })).toEqual([
      "Dcuno pierde 2 PA",
    ]);
    expect(texts({ t: "die", targetId: FOE })).toEqual([
      "Larva Azul ha muerto",
    ]);
    expect(
      texts({
        t: "spell",
        spellId: 141,
        cell: 70,
        gfx: 806,
        level: 1,
        visualType: 21,
        anim: { kind: "none" },
        front: true,
      }),
    ).toEqual(["Dcuno lanza Presión"]);

    // Sin la clave en el lang, plantilla en español con tildes.
    const bare: LangData = { ...LANG, lang: {} };
    expect(
      texts(
        { t: "lp", type: 100, targetId: FOE, delta: -12, element: 1 },
        OWN_ID,
        bare,
      ),
    ).toEqual(["Larva Azul pierde 12 PV"]);
    expect(
      texts({ t: "mp", type: 127, targetId: OWN_ID, delta: 1 }, OWN_ID, bare),
    ).toEqual(["Dcuno gana 1 PM"]);
    expect(texts({ t: "tackle" }, OWN_ID, bare)).toEqual([
      "Dcuno no consigue escapar del placaje",
    ]);
    expect(texts({ t: "criticalFail", spellId: 141 }, OWN_ID, bare)).toEqual([
      "¡Fallo crítico!",
    ]);
    expect(
      texts({ t: "critical", weapon: true, raw: "0" }, OWN_ID, bare),
    ).toEqual(["¡Golpe crítico!"]);
    expect(
      texts(
        { t: "state", targetId: OWN_ID, stateId: 3, on: true },
        OWN_ID,
        bare,
      ),
    ).toEqual(["Dcuno entra en el estado Pesado"]);
    expect(
      texts(
        { t: "state", targetId: OWN_ID, stateId: 3, on: false },
        OWN_ID,
        bare,
      ),
    ).toEqual(["Dcuno sale del estado Pesado"]);
    expect(
      texts({ t: "dodgeAp", targetId: OWN_ID, value: 2 }, FOE, bare),
    ).toEqual(["Dcuno esquiva la pérdida de 2 PA"]);

    // Línea de pelea: tipo, canal de información, hora del evento y sin `id`.
    const [line] = fightLogLines(
      [ev(7, FOE, { t: "die", targetId: FOE })],
      s,
      LANG,
    );
    expect(line?.kind).toBe("fight");
    expect(line?.channel).toBe("i");
    expect(line?.at).toBe(70);
    expect(line).not.toHaveProperty("id");

    // Sin línea: PA o PM gastados, hitos, movimiento y estados vacíos de mensaje.
    for (const action of [
      { t: "ap", type: 102, targetId: OWN_ID, delta: -5 },
      { t: "mp", type: 129, targetId: OWN_ID, delta: -1 },
      { t: "move", path: "ab" },
      { t: "start" },
      { t: "turnStart", id: OWN_ID, serial: 1 },
      { t: "turnEnd", id: OWN_ID },
      { t: "slide", targetId: FOE, cell: 3 },
    ] as const) {
      expect(texts(action)).toEqual([]);
    }

    // Fin de pelea: enlace para reabrir el resultado y las líneas del propio.
    const ended = withFight(s, { phase: "ended", result: RESULT });
    const end = fightLogLines([ev(9, null, { t: "end" })], ended, LANG);
    expect(end[0]?.parts).toEqual([
      { t: "fightResult", v: "Combate terminado" },
    ]);
    const endTexts = end.map((l) =>
      l.parts.map((p) => ("v" in p ? p.v : "")).join(""),
    );
    expect(endTexts.slice(1)).toEqual([
      "Experiencia ganada: 1.250",
      "Kamas ganadas: 320",
      "Experiencia de gremio ganada: 40",
      "Experiencia de montura ganada: 15",
    ]);
    expect(end.every((l) => l.kind === "fight" && l.channel === "i")).toBe(
      true,
    );
  });

  it("fightLog skips state lines for fighters not yet on the map", () => {
    // El `GA;950` llega antes del `GM` de los luchadores: sin actor no hay nombre ni línea.
    expect(texts({ t: "state", targetId: -77, stateId: 8, on: false })).toEqual(
      [],
    );
    expect(texts({ t: "state", targetId: FOE, stateId: 3, on: true })).toEqual([
      "Larva Azul entra en el estado Pesado",
    ]);
  });

  it("fightLog says nothing for a state without a name in the lang", () => {
    // `getStateText(id)` = `ST[id].n` (DofusTranslator.as:29937): los estados modernos
    // (`ModernStateProtocol.java:29`) no están en `states.json` y no tienen nombre que enseñar.
    expect(
      texts({ t: "state", targetId: FOE, stateId: 3360, on: true }),
    ).toEqual([]);
    expect(
      texts({ t: "state", targetId: FOE, stateId: 3360, on: false }),
    ).toEqual([]);
  });
});

/** Resultado de pelea de prueba: el propio gana con botín; un monstruo (plantilla 200) pierde. */
const RESULT: FightResult = {
  durationMs: 61000,
  stars: 3,
  initiatorId: OWN_ID,
  type: 0,
  lines: [
    {
      kind: "xp",
      result: 2,
      id: OWN_ID,
      name: "Dcuno",
      level: 8,
      bonus: 0,
      dead: false,
      xpMin: 10500,
      xp: 12463,
      xpMax: 14500,
      xpWon: 1250,
      xpGuild: 40,
      xpMount: 15,
      drops: [
        { templateId: 700, quantity: 3, rarity: null },
        { templateId: 701, quantity: 1, rarity: 2 },
      ],
      kamas: 320,
    },
    {
      kind: "xp",
      result: 2,
      id: ALLY,
      name: "Dcdos",
      level: 1,
      bonus: 0,
      dead: true,
      xpMin: 0,
      xp: 50,
      xpMax: 110,
      xpWon: 50,
      xpGuild: 0,
      xpMount: 0,
      drops: [],
      kamas: 0,
    },
    {
      kind: "xp",
      result: 0,
      id: FOE,
      name: "200",
      level: 5,
      bonus: 0,
      dead: true,
      xpMin: 0,
      xp: 0,
      xpMax: 0,
      xpWon: 0,
      xpGuild: 0,
      xpMount: 0,
      drops: [],
      kamas: 0,
    },
    { kind: "chest", drops: [], kamas: 0 },
  ],
};

describe("selectFightResultView", () => {
  let duel: { state: SessionState; label: string } | null = null;

  beforeAll(async () => {
    const raw = import.meta.glob(
      "../../../../fixtures/scenarios/fight-duel.jsonl",
      { query: "?raw", import: "default", eager: true },
    );
    const records = parseRecords(Object.values(raw)[0]);
    let last: SessionState | null = null;
    await runFightScenario(records, (id, st) => {
      if (id === "h1" && st.fight?.result != null) last = st;
    });
    duel = last === null ? null : { state: last, label: "h1" };
  });

  it("selectFightResultView: lost energy of this fight or of the last one", () => {
    const s = withFight(active(), { result: RESULT, energyLost: 110 });
    expect(selectFightResultView(RESULT, s, LANG).energyLost).toBe(110);
    // Tras el `GDM`: el resultado y la energía de `lastFight*`.
    const after: SessionState = {
      ...s,
      fight: null,
      lastFightResult: RESULT,
      lastFightEnergyLost: 110,
    };
    expect(selectFightResultView(RESULT, after, LANG).energyLost).toBe(110);
    // Otro resultado (o sin `Im034`): sin cifra.
    expect(
      selectFightResultView({ ...RESULT }, after, LANG).energyLost,
    ).toBeNull();
    expect(selectFightResultView(RESULT, active(), LANG).energyLost).toBeNull();
  });

  it("selectFightResultView: winner title drops and xp bar", () => {
    const s = active();
    const view = selectFightResultView(RESULT, s, LANG);
    expect(view.won).toBe(true);
    expect(view.title).toBe("Victoria · Dcuno");
    expect(view.durationMs).toBe(61000);
    expect(view.stars).toBe(3);
    expect(view.aggression).toBe(false);
    expect(view.me).toEqual({
      xp: 1250,
      kamas: 320,
      guildXp: 40,
      mountXp: 15,
      drops: [
        { templateId: 700, name: "Pan", quantity: 3, rarity: null },
        { templateId: 701, name: "Madera", quantity: 1, rarity: 2 },
      ],
    });
    expect(view.xpBar).toEqual({
      min: 10500,
      value: 12463,
      max: 14500,
      gained: 1250,
    });
    expect(view.winners.map((r) => [r.id, r.name, r.isMe, r.dead])).toEqual([
      [OWN_ID, "Dcuno", true, false],
      [ALLY, "Dcdos", false, true],
    ]);
    // El perdedor trae la plantilla del monstruo como texto: se resuelve con el lang.
    expect(view.losers.map((r) => [r.id, r.name, r.level])).toEqual([
      [FOE, "Larva Azul", 5],
    ]);
    expect(view.winners[0]?.drops).toHaveLength(2);
    expect(view.winners[0]?.honour).toBeNull();

    // Perdedor: «Fin del combate».
    const loser = selectFightResultView(
      {
        ...RESULT,
        lines: RESULT.lines.map((l) =>
          l.kind === "xp" && l.id === OWN_ID ? { ...l, result: 0 as const } : l,
        ),
      },
      s,
      LANG,
    );
    expect(loser.won).toBe(false);
    expect(loser.title).toBe("Fin del combate · Dcuno");
    expect(loser.me?.xp).toBe(1250);

    // Sin línea propia (espectador): sin `me` ni barra.
    const spectator = selectFightResultView(
      {
        ...RESULT,
        lines: RESULT.lines.filter((l) => l.kind !== "xp" || l.id !== OWN_ID),
      },
      s,
      LANG,
    );
    expect(spectator.me).toBeNull();
    expect(spectator.xpBar).toBeNull();
    expect(spectator.won).toBe(false);

    // Agresión: columnas de honor.
    const aggr = selectFightResultView(
      {
        ...RESULT,
        type: 1,
        lines: [
          {
            kind: "honor",
            result: 2,
            id: OWN_ID,
            name: "Dcuno",
            level: 8,
            bonus: 0,
            dead: false,
            honorMin: 0,
            honor: 300,
            honorMax: 500,
            honorWon: 25,
            grade: 2,
            dishonor: 4,
            dishonorWon: 1,
            alignment: null,
            drops: [],
            kamas: 10,
            xpMin: 0,
            xp: 100,
            xpMax: 200,
            xpWon: 30,
          },
        ],
      },
      s,
      LANG,
    );
    expect(aggr.aggression).toBe(true);
    expect(aggr.winners[0]?.honour).toEqual({
      min: 0,
      value: 300,
      max: 500,
      gained: 25,
    });
    expect(aggr.winners[0]?.dishonour).toEqual({ value: 4, gained: 1 });
    expect(aggr.winners[0]?.xp).toEqual({
      min: 0,
      value: 100,
      max: 200,
      gained: 30,
    });
    expect(aggr.me?.xp).toBe(30);
    expect(aggr.me?.kamas).toBe(10);

    // Duelo grabado contra Demonis: gana el propio (personaje 38) y la barra sale de su línea.
    expect(duel, "falta el duelo grabado").not.toBeNull();
    const real = duel as { state: SessionState };
    const result = real.state.fight?.result as FightResult;
    const recorded = selectFightResultView(result, real.state, LANG);
    expect(recorded.won).toBe(true);
    expect(recorded.title).toBe(`Victoria · ${real.state.character?.name}`);
    expect(recorded.xpBar).toEqual({
      min: 10500,
      value: 12463,
      max: 14500,
      gained: 0,
    });
    expect(recorded.winners.map((r) => r.id)).toEqual([38]);
    expect(recorded.losers.map((r) => [r.id, r.dead])).toEqual([[39, true]]);
    expect(recorded.durationMs).toBe(2256);

    // Los mismos eventos grabados dan comandos y líneas sin lanzar.
    const events = real.state.fight?.events ?? [];
    const commands = fightFxCommands(events, real.state, LANG);
    expect(commands.filter((c) => c.kind === "spell")).toHaveLength(2);
    expect(
      commands
        .filter((c) => c.kind === "points")
        .map((c) => (c as { text: string }).text),
    ).toEqual([" -5", " -9"]);
    const dies = commands.filter((c) => c.kind === "remove");
    expect(dies).toHaveLength(1);
    const log = fightLogLines(events, real.state, LANG);
    expect(log.some((l) => l.parts.some((p) => p.t === "fightResult"))).toBe(
      true,
    );
  });
});

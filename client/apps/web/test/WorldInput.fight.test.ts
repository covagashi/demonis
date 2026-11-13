// @vitest-environment jsdom
/**
 * Modos de interacción del mundo en pelea (sprint 18, T5; `docs/fight-ui.md` §2). Los selectores
 * de previsualización y de lanzamiento se sustituyen por dobles: aquí se prueba el enrutado (qué
 * intención sale, cuándo, y qué marcas se pintan), no la aritmética de T2.
 */

import {
  EMPTY_LANG,
  type FighterState,
  type FightState,
  type Intent,
  type IntentResult,
  type SessionState,
} from "@dc/game-core";
import type { CellHighlight, WorldEvent, WorldEventName } from "@dc/world";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FightUiState } from "../src/renderer/fight/fightUi";

const cast = vi.hoisted(() => ({
  ok: new Set<number>(),
}));

vi.mock("@dc/game-core", async (importOriginal) => {
  const real = await importOriginal<typeof import("@dc/game-core")>();
  return {
    ...real,
    selectSpellCast: (
      _s: unknown,
      _l: unknown,
      _spell: number,
      cell: number,
    ) => (cast.ok.has(cell) ? { ok: true } : { ok: false, reason: "los" }),
    selectSpellPreview: (
      _s: unknown,
      _l: unknown,
      _spell: unknown,
      hover: number | null,
    ) => ({
      rangeCells: [100, 101, 102],
      allowedCells: [...cast.ok],
      zoneCells: hover !== null && cast.ok.has(hover) ? [hover] : [],
      canCast: hover !== null && cast.ok.has(hover),
      reason: hover !== null && !cast.ok.has(hover) ? "los" : null,
    }),
    selectMovePreview: () => ({
      reach: new Map([
        [60, 1],
        [61, 2],
      ]),
      path: null,
      tackleRisk: false,
      stopsAt: null,
    }),
    selectSpellBar: () => [
      {
        spellId: 141,
        level: 1,
        position: 1,
        name: "Presión",
        iconRef: 141,
        availability: "ok",
        cooldownTurns: 0,
      },
    ],
  };
});

const { attachWorldInput } = await import("../src/renderer/world/WorldInput");
const { fightCommands, patchFightUi, registerFightCommands, resetFightUi } =
  await import("../src/renderer/fight/fightUi");
const { registerWorldShortcuts } = await import(
  "../src/renderer/world/worldShortcuts"
);
const { getShortcutHandler } = await import("@dc/ui");
const { attachShortcutDispatcher } = await import(
  "../src/renderer/shortcuts/ShortcutDispatcher"
);
const { DEFAULT_SHORTCUTS } = await import("@dc/game-core");

const OWN = 38;
const SUMMON = -7;
const FOE = -1;

function fighter(id: number, over: Partial<FighterState> = {}): FighterState {
  return {
    id,
    team: 0,
    cell: 0,
    dir: 1,
    hp: 50,
    hpMax: 50,
    ap: 6,
    mp: 3,
    dead: false,
    hidden: false,
    ready: false,
    states: new Set(),
    summonedBy: null,
    carriedBy: null,
    kind: "player",
    ...over,
  };
}

function fightState(over: Partial<FightState>): SessionState {
  const fight = {
    fightKey: "h1:10000:1",
    phase: "active",
    type: 4,
    duel: false,
    spectator: false,
    canCancel: false,
    placementEndsAt: null,
    myTeam: 0,
    placementCells: [
      [40, 41, 42],
      [300, 301],
    ],
    fighters: new Map([
      [OWN, fighter(OWN, { cell: 40 })],
      [SUMMON, fighter(SUMMON, { cell: 41, kind: "monster", summonedBy: OWN })],
      [FOE, fighter(FOE, { team: 1, cell: 300, kind: "monster" })],
    ]),
    turnOrder: [OWN, FOE],
    turn: {
      actorId: OWN,
      total: 1,
      startedAt: 0,
      durationMs: 30000,
      passive: false,
    },
    turnSerial: 1,
    controlledId: null,
    controlledInfo: null,
    summons: { count: 1, max: 1, controllable: [SUMMON] },
    effects: [],
    challenges: [],
    zones: new Map(),
    cellOverrides: new Map(),
    spellCasts: new Map(),
    events: [],
    eventSeq: 0,
    result: null,
    ...over,
  } as FightState;
  return {
    sessionId: "h1",
    map: { id: 10000 },
    character: { id: OWN, name: "Dcuno" },
    actors: new Map(),
    spells: { byId: new Map(), shortcuts: new Map([[1, 141]]) },
    pending: { fight: { castOpenSince: null, passQueued: false } },
    fight,
  } as unknown as SessionState;
}

function event(over: Partial<WorldEvent>): WorldEvent {
  return {
    cellId: 10,
    button: 0,
    shift: false,
    ctrl: false,
    screen: { x: 5, y: 6 },
    world: { x: 0, y: 0 },
    ...over,
  };
}

function setup(
  state: SessionState,
  fightSettings?: { showMoveRange?: boolean },
) {
  const handlers = new Map<WorldEventName, (e: WorldEvent) => void>();
  const intents: Intent[] = [];
  const notices: string[] = [];
  const highlights: CellHighlight[][] = [];
  const cursors: string[] = [];
  /** Estado de UI de pelea acumulado (lo que va recibiendo `patch`). */
  const ui: Partial<FightUiState> = {};
  const handle = attachWorldInput({
    view: {
      on(name, cb) {
        handlers.set(name, cb);
        return () => handlers.delete(name);
      },
      flashCells: vi.fn(),
      setHighlights: (list) => highlights.push([...list]),
      setCursor: (kind) => cursors.push(kind),
    },
    getState: () => state,
    getLang: () => EMPTY_LANG,
    run: (intent): IntentResult => {
      intents.push(intent);
      return { ok: true };
    },
    openMenu: vi.fn(),
    warn: vi.fn(),
    notify: (text) => notices.push(text),
    fightUi: {
      patch: (patch) => {
        Object.assign(ui, patch);
        patchFightUi(patch);
      },
      register: registerFightCommands,
    },
    ...(fightSettings === undefined
      ? {}
      : { getFightSettings: () => fightSettings }),
  });
  handle.sync();
  const emit = (name: WorldEventName, over: Partial<WorldEvent>) =>
    handlers.get(name)?.(event(over));
  return { handle, emit, intents, notices, highlights, cursors, ui };
}

const key = (k: string) => ({
  key: k,
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  shiftKey: false,
});

describe("WorldInput fight", () => {
  beforeEach(() => {
    cast.ok.clear();
    resetFightUi();
  });

  it("WorldInput fight: spell mode click casts only when castable", () => {
    const { handle, emit, intents, notices, cursors } = setup(fightState({}));
    expect(handle.mode()).toEqual({ kind: "move" });
    expect(handle.highlights().get("move.reach")).toEqual([60, 61]);
    // Atajo 1: hechizo del hueco 1 de la barra.
    fightCommands.selectSpell(141, false);
    expect(handle.mode()).toEqual({ kind: "spell", spellId: 141 });
    expect(handle.highlights().get("move.reach")).toBeUndefined();
    expect(handle.highlights().get("spell.range")).toEqual([100, 101, 102]);

    // Celda sin línea de visión: no se envía nada y el motivo va al chat.
    emit("cellHover", { cellId: 101 });
    expect(cursors.at(-1)).toBe("forbidden");
    emit("cellClick", { cellId: 101 });
    expect(intents).toEqual([]);
    expect(notices).toEqual(["No hay línea de visión"]);
    expect(handle.mode()).toEqual({ kind: "spell", spellId: 141 });

    // Celda válida (V4): `castSpell` y vuelta a `move`.
    cast.ok.add(102);
    emit("cellHover", { cellId: 102 });
    expect(cursors.at(-1)).toBe("spell");
    expect(handle.highlights().get("spell.zone")).toEqual([102]);
    emit("cellClick", { cellId: 102 });
    expect(intents).toEqual([{ type: "castSpell", spellId: 141, cell: 102 }]);
    expect(handle.mode()).toEqual({ kind: "move" });
    expect(handle.highlights().get("spell.zone")).toBeUndefined();

    // Clic sobre un luchador en modo hechizo: apunta a su celda.
    cast.ok.add(300);
    fightCommands.selectSpell(141, false);
    emit("actorClick", { actorId: FOE, cellId: 299 });
    expect(intents.at(-1)).toEqual({
      type: "castSpell",
      spellId: 141,
      cell: 300,
    });
  });

  it("WorldInput fight: escape returns to move", () => {
    const { handle, emit, highlights, intents } = setup(fightState({}));
    fightCommands.selectSpell(141, false);
    expect(handle.mode().kind).toBe("spell");
    highlights.length = 0;
    expect(handle.cancelMode()).toBe(true);
    expect(handle.mode()).toEqual({ kind: "move" });
    const cleared = highlights.flat().filter((h) => h.cells.length === 0);
    // Se borra el alcance (las celdas válidas estaban vacías) y vuelven las alcanzables.
    expect(cleared.map((h) => h.key)).toEqual(["spell.range"]);
    expect(handle.highlights().get("move.reach")).toEqual([60, 61]);
    expect(handle.highlights().get("spell.range")).toBeUndefined();
    // Fuera de `spell`/`weapon`, `Esc` no es suyo (lo atienden las ventanas).
    expect(handle.cancelMode()).toBe(false);
    // El clic derecho también cancela, sin abrir el menú ni enviar nada.
    fightCommands.selectSpell(141, false);
    emit("cellClick", { cellId: 5, button: 2 });
    expect(handle.mode()).toEqual({ kind: "move" });
    // En `move`, el clic en una celda alcanzable mueve.
    emit("cellClick", { cellId: 61 });
    expect(intents).toEqual([{ type: "fightMove", cell: 61 }]);
  });

  it("WorldInput fight: drag ally to free cell sends Gm id cell", () => {
    const state = fightState({ phase: "placement", turn: null });
    const { handle, emit, intents } = setup(state);
    expect(handle.mode()).toEqual({ kind: "placement" });
    expect(handle.highlights().get("placement.team0")).toEqual([40, 41, 42]);
    expect(handle.highlights().get("placement.team1")).toEqual([300, 301]);
    // Invocación controlable a una casilla libre de mi equipo: `Gm<id>|<celda>`.
    emit("dragDrop", { cellId: 42, from: { cellId: 41, actorId: SUMMON } });
    expect(intents).toEqual([
      { type: "fightMoveControlled", fighterId: SUMMON, cell: 42 },
    ]);
    // El propio sobre un aliado: cambio de sitio.
    emit("dragDrop", { cellId: 41, actorId: SUMMON, from: { cellId: 40 } });
    expect(intents.at(-1)).toEqual({ type: "fightSwap", fighterId: SUMMON });
    // Fuera de mis casillas o desde un rival: nada.
    emit("dragDrop", { cellId: 301, from: { cellId: 40, actorId: OWN } });
    emit("dragDrop", { cellId: 42, from: { cellId: 300, actorId: FOE } });
    expect(intents).toHaveLength(2);
    // Clic en una casilla de mi equipo: `fightPlace`.
    emit("cellClick", { cellId: 42 });
    expect(intents.at(-1)).toEqual({ type: "fightPlace", cell: 42 });
  });

  it("WorldInput fight: placement cells are blue for my team and red for the rival", () => {
    const colours = (state: SessionState) => {
      const { highlights } = setup(state);
      const drawn = new Map(
        highlights.flat().map((h) => [h.key, h.color] as const),
      );
      return [drawn.get("placement.team0"), drawn.get("placement.team1")];
    };
    // Mi equipo es el 0: sus casillas azules (maqueta v10), las del 1 rojas.
    expect(colours(fightState({ phase: "placement", turn: null }))).toEqual([
      0x0000ff, 0xff0000,
    ]);
    // Mi equipo es el 1.
    const other = fightState({
      phase: "placement",
      turn: null,
      myTeam: 1,
      fighters: new Map([
        [OWN, fighter(OWN, { team: 1, cell: 300 })],
        [FOE, fighter(FOE, { team: 0, cell: 40, kind: "monster" })],
      ]),
    });
    expect(colours(other)).toEqual([0xff0000, 0x0000ff]);
    // Espectador: por índice, como el Flash.
    const watcher = fightState({
      phase: "placement",
      turn: null,
      spectator: true,
      myTeam: null,
      fighters: new Map([[FOE, fighter(FOE, { team: 1, cell: 300 })]]),
    });
    expect(colours(watcher)).toEqual([0xff0000, 0x0000ff]);
  });

  it("WorldInput fight: space released without dragging passes the turn", () => {
    const { handle, intents } = setup(fightState({}));
    handle.keyDown({ ...key(" "), code: "Space" });
    handle.armSpacePass();
    handle.pointerDown();
    expect(handle.keyUp({ key: " ", code: "Space" })).toBe(false);
    // Sin el atajo `passTurn` armado, el `Espacio` solo panea.
    handle.keyDown({ ...key(" "), code: "Space" });
    expect(handle.keyUp({ key: " ", code: "Space" })).toBe(false);
    handle.keyDown({ ...key(" "), code: "Space" });
    handle.armSpacePass();
    expect(handle.keyUp({ key: " ", code: "Space" })).toBe(true);
    expect(intents).toEqual([{ type: "passTurn" }]);
  });

  it("passTurn space follows the shortcut assignment", () => {
    const { handle, intents } = setup(fightState({}));
    const off = registerWorldShortcuts(handle);
    let shortcuts = DEFAULT_SHORTCUTS;
    const detach = attachShortcutDispatcher({
      getShortcuts: () => shortcuts,
      getContext: () => ({ active: ["world"], typing: false }),
    });
    // Lo que hacen el despachador y los oyentes de `WorldHost` con una pulsación real.
    const tap = (init: KeyboardEventInit): void => {
      window.dispatchEvent(new KeyboardEvent("keydown", init));
      handle.keyDown({ ...key(init.key ?? ""), code: init.code ?? "" });
      handle.keyUp({ key: init.key ?? "", code: init.code ?? "" });
    };
    tap({ key: " ", code: "Space" });
    expect(intents).toEqual([{ type: "passTurn" }]);
    // `Mayús+Espacio` no es el atajo: no pasa.
    tap({ key: " ", code: "Space", shiftKey: true });
    expect(intents).toHaveLength(1);
    // Alternativo quitado en la pestaña Atajos: el `Espacio` ya no pasa el turno.
    shortcuts = {
      ...DEFAULT_SHORTCUTS,
      passTurn: { main: DEFAULT_SHORTCUTS.passTurn?.main ?? null, alt: null },
    };
    tap({ key: " ", code: "Space" });
    expect(intents).toHaveLength(1);
    detach();
    off();
  });

  it("passTurn key sends pass in own turn", () => {
    const { handle, intents } = setup(fightState({}));
    const off = registerWorldShortcuts(handle);
    const press = (init?: KeyboardEventInit) =>
      getShortcutHandler("passTurn")?.handler(
        new KeyboardEvent("keydown", init),
      );
    press({ code: "F1" });
    expect(intents).toEqual([{ type: "passTurn" }]);
    // El `Espacio` alternativo lo atiende `WorldInput` al soltarlo: el atajo lo deja pasar.
    expect(press({ code: "Space" })).toBe(false);
    expect(intents).toHaveLength(1);
    off();
    expect(getShortcutHandler("passTurn")).toBeUndefined();
  });

  it("passTurn key in placement toggles ready (GR1)", () => {
    const { handle, intents } = setup(
      fightState({ phase: "placement", turn: null }),
    );
    const off = registerWorldShortcuts(handle);
    getShortcutHandler("passTurn")?.handler(new KeyboardEvent("keydown"));
    expect(intents).toEqual([{ type: "fightReady", ready: true }]);
    off();
  });

  it("weaponAttack key toggles weapon mode", () => {
    const { handle } = setup(fightState({}));
    const off = registerWorldShortcuts(handle);
    getShortcutHandler("weaponAttack")?.handler(new KeyboardEvent("keydown"));
    expect(handle.mode()).toEqual({ kind: "weapon" });
    getShortcutHandler("weaponAttack")?.handler(new KeyboardEvent("keydown"));
    expect(handle.mode()).toEqual({ kind: "move" });
    off();
  });

  it("escape key leaves spell mode and lets other Esc pass", () => {
    const { handle } = setup(fightState({}));
    const off = registerWorldShortcuts(handle);
    const esc = () =>
      getShortcutHandler("escape")?.handler(new KeyboardEvent("keydown"));
    expect(esc()).toBe(false);
    fightCommands.selectSpell(141, false);
    expect(handle.mode().kind).toBe("spell");
    expect(esc()).toBe(true);
    expect(handle.mode()).toEqual({ kind: "move" });
    off();
  });

  it("showMoveRange setting paints or hides the move reach", () => {
    const reach = (list: CellHighlight[][]) =>
      list.flat().some((h) => h.cells.join() === "60,61");
    const on = setup(fightState({}), { showMoveRange: true });
    expect(reach(on.highlights)).toBe(true);
    const off = setup(fightState({}), { showMoveRange: false });
    expect(reach(off.highlights)).toBe(false);
  });
});

/**
 * Sprint 55 (T3): con el dedo (`touch: true`) el clic en pelea pasa por el apuntado de dos toques
 * (`fight/touchAim.ts`): primer toque = vista previa y tarjeta (`aim`), segundo en la misma casilla
 * o «Ir» / «Lanzar» = la intención del clic; ✕, fuera del mapa o del alcance cancela.
 */
describe("WorldInput fight touch", () => {
  beforeEach(() => {
    cast.ok.clear();
    resetFightUi();
  });

  it("two taps on a reachable cell move; the first one only previews", () => {
    const { emit, intents, ui } = setup(fightState({}));
    emit("cellClick", { cellId: 61, touch: true, screen: { x: 40, y: 50 } });
    expect(intents).toEqual([]);
    expect(ui.aim).toEqual({
      kind: "move",
      cell: 61,
      screen: { x: 40, y: 50 },
      targetId: null,
      reason: null,
    });
    // Otra casilla del alcance cambia la vista previa.
    emit("cellClick", { cellId: 60, touch: true });
    expect(ui.aim?.cell).toBe(60);
    expect(intents).toEqual([]);
    emit("cellClick", { cellId: 60, touch: true });
    expect(intents).toEqual([{ type: "fightMove", cell: 60 }]);
    expect(ui.aim).toBeNull();
  });

  it("«Ir» confirms and ✕ or a tap off the map cancels", () => {
    const { emit, intents, ui } = setup(fightState({}));
    emit("cellClick", { cellId: 61, touch: true });
    fightCommands.cancelAim?.();
    expect(ui.aim).toBeNull();
    emit("cellClick", { cellId: 61, touch: true });
    emit("cellClick", { cellId: null, touch: true });
    expect(ui.aim).toBeNull();
    expect(intents).toEqual([]);
    emit("cellClick", { cellId: 61, touch: true });
    fightCommands.confirmAim?.();
    expect(intents).toEqual([{ type: "fightMove", cell: 61 }]);
    // Fuera del alcance: ni vista previa ni movimiento.
    emit("cellClick", { cellId: 999, touch: true });
    expect(ui.aim).toBeNull();
    expect(intents).toHaveLength(1);
  });

  it("a tap on a fighter shows its card; a second tap closes it", () => {
    const { emit, intents, ui } = setup(fightState({}));
    emit("actorClick", {
      actorId: FOE,
      cellId: 300,
      touch: true,
      screen: { x: 7, y: 8 },
    });
    expect(ui.hover).toEqual({ actorId: FOE, screen: { x: 7, y: 8 } });
    expect(ui.aim ?? null).toBeNull();
    emit("actorClick", { actorId: FOE, cellId: 300, touch: true });
    expect(ui.hover).toBeNull();
    expect(intents).toEqual([]);
  });

  it("spell: first tap shows the zone, second casts; out of range cancels the spell", () => {
    const { handle, emit, intents, ui } = setup(fightState({}));
    fightCommands.selectSpell(141, false);
    cast.ok.add(102);
    emit("cellClick", { cellId: 102, touch: true });
    expect(intents).toEqual([]);
    expect(handle.highlights().get("spell.zone")).toEqual([102]);
    expect(ui.aim).toMatchObject({ kind: "spell", cell: 102, reason: null });
    emit("cellClick", { cellId: 102, touch: true });
    expect(intents).toEqual([{ type: "castSpell", spellId: 141, cell: 102 }]);
    expect(handle.mode()).toEqual({ kind: "move" });

    // En el alcance pero sin línea de visión: vista previa con el motivo, y «Lanzar» no envía.
    fightCommands.selectSpell(141, false);
    emit("cellClick", { cellId: 101, touch: true });
    expect(ui.aim).toMatchObject({ cell: 101, reason: "los" });
    // Fuera del alcance: se sale del hechizo.
    emit("cellClick", { cellId: 5, touch: true });
    expect(handle.mode()).toEqual({ kind: "move" });
    expect(ui.aim).toBeNull();
    expect(intents).toHaveLength(1);
  });

  it("the mouse keeps the one-click behaviour", () => {
    const { emit, intents, ui } = setup(fightState({}));
    emit("cellClick", { cellId: 61 });
    expect(intents).toEqual([{ type: "fightMove", cell: 61 }]);
    expect(ui.aim ?? null).toBeNull();
  });
});

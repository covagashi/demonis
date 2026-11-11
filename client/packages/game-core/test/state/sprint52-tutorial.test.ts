import { describe, expect, it } from "vitest";

import { attachTutorialDriver } from "../../src/tutorial/driver";
import type { TutorialBloc, TutorialScript } from "../../src/tutorial/types";
import { enterWorld, OWN_ID, type World } from "../movement/harness";

const KEY = "30_7001010000";

function script(
  blocs: TutorialBloc[],
  over: Partial<TutorialScript> = {},
): TutorialScript {
  return {
    mapId: 10000,
    rootBlocId: blocs[0]?.id ?? 0,
    rootExitBlocId: null,
    canCancel: false,
    blocs,
    ...over,
  };
}

const act = (
  id: number,
  code: string,
  params: unknown[],
  next: number | number[] | null,
): TutorialBloc => ({
  kind: "action",
  id,
  code,
  params,
  next,
  keepLastWaiting: false,
});

const wait = (
  id: number,
  timeout: number,
  cases: [string, unknown[] | null, number | number[]][],
): TutorialBloc => ({
  kind: "waiting",
  id,
  timeout,
  cases: cases.map(([code, params, next]) => ({ code, params, next })),
});

/** La ruleta del bouftou (`data/tutorials/30_7001010000.swf`) con celdas del mapa 10000. */
const ROULETTE = script([
  act(10, "GFX_ADD_SPRITE", [-2, 9072, 99, 1, "", -1, -1, -1], 20),
  act(20, "GFX_MOVE_SPRITE", [0, 70], 30),
  act(30, "GFX_SPRITE_DIR", [0, 7], 40),
  act(40, "GFX_SPRITE_ANIM", [0, "anim8"], 50),
  wait(50, 400, [["TIMEOUT", null, 60]]),
  act(60, "GFX_SPRITE_ANIM", [-2, "lose"], 70),
  wait(70, 10000, [["TIMEOUT", null, 80]]),
  act(80, "GFX_ADD_SPRITE_BUBBLE", ["c99", "Qué lástima"], 90),
  wait(90, 2000, [["TIMEOUT", null, 100]]),
  act(100, "GFX_REMOVE_SPRITE", [-2], 1000),
  act(1000, "END", [0], null),
]);

function begin(s: TutorialScript, ownCell = 28): World {
  const w = enterWorld({ ownCell });
  w.emit("TC30|7001010000");
  w.session.do({ type: "tutorialStart", key: KEY, script: s });
  return w;
}

const tutorial = (w: World) => w.session.getState().world.tutorial;

describe("sprint 52: minijuego del PNJ de pago (T1, H17)", () => {
  it("TC leaves the tutorial loading until the script arrives", () => {
    const w = enterWorld();
    w.emit("TC30|7001010000");
    expect(tutorial(w)).toMatchObject({ key: KEY, id: 30, phase: "loading" });
    // Una clave que no es la del `TC` no lo arranca.
    expect(
      w.session.do({
        type: "tutorialStart",
        key: "31_7001010000",
        script: ROULETTE,
      }).ok,
    ).toBe(false);
  });

  it("plays the roulette and answers TV0 with the cell and direction the script left", () => {
    const w = begin(ROULETTE);
    const driver = attachTutorialDriver(w.session, w.clock);
    const s0 = w.session.getState();
    expect(s0.actors.get(-2)).toMatchObject({ cell: 99, kind: "player" });
    // El personaje anda a la 70 (camino de 3 celdas sin diagonales) y la secuencia espera.
    expect(s0.actors.get(OWN_ID)?.cell).toBe(70);
    expect(tutorial(w)?.pc).toBe(30);
    const busy = tutorial(w)?.busyUntil ?? 0;
    expect(busy).toBeGreaterThan(w.clock.now());

    w.clock.advance(busy - w.clock.now());
    expect(w.session.getState().actors.get(OWN_ID)).toMatchObject({
      dir: 7,
      anim: { name: "anim8", loop: false, until: null },
    });
    expect(tutorial(w)).toMatchObject({ waiting: 50, pc: null });

    w.clock.advance(400);
    expect(w.session.getState().actors.get(-2)?.anim?.name).toBe("lose");
    w.clock.advance(10000);
    // `c99` es quien está en la celda 99: el sprite -2.
    expect(w.session.getState().chat.overheads?.at(-1)).toMatchObject({
      actorId: -2,
      kind: "say",
      text: "Qué lástima",
    });
    expect(w.sent()).toEqual([]);
    w.clock.advance(200 + 2000);
    expect(w.sent()).toEqual(["TV0|70|7"]);
    expect(tutorial(w)).toBeNull();
    expect(w.session.getState().actors.has(-2)).toBe(false);
    driver.detach();
  });

  it("cell clicks follow the matching case, then DEFAULT; random lists are deterministic", () => {
    const s = script([
      act(1, "VAR_SET", ["hits", 0], 2),
      wait(2, 0, [
        ["CELL_RELEASE", [[42], [56]], [10, 20]],
        ["DEFAULT", null, 30],
      ]),
      act(10, "VAR_ADD", ["hits", 1], 11),
      {
        kind: "if",
        id: 11,
        left: "hits",
        operator: "=",
        right: 1,
        ifTrue: 2,
        ifFalse: 30,
      },
      act(20, "END", [2], null),
      act(30, "END", [4], null),
    ]);
    const w = begin(s);
    expect(tutorial(w)?.waiting).toBe(2);
    // 42: el caso 0 (siguiente 10), suma y vuelve a esperar.
    w.session.do({ type: "moveTo", cell: 42 });
    expect(tutorial(w)?.vars).toEqual({ hits: 1 });
    expect(tutorial(w)?.waiting).toBe(2);
    // El clic manda `YAC` y no anda.
    expect(w.sent()).toEqual(["YAC"]);
    expect(w.session.getState().actors.get(OWN_ID)?.cell).toBe(28);
    // 56: el caso 1 (siguiente 20) termina con la lista 2.
    w.session.do({ type: "moveTo", cell: 56 });
    expect(w.sent()).toEqual(["YAC", "YAC", "TV2|28|1"]);

    const w2 = begin(s);
    w2.session.do({
      type: "tutorialClick",
      event: { code: "CELL_RELEASE", cell: 85 },
    });
    expect(w2.sent()).toEqual(["TV4|28|1"]);
  });

  it("INTERAC_SET INTERACTION_CELL_NONE ignores cell clicks but not sprite clicks", () => {
    const s = script([
      act(1, "INTERAC_SET", ["INTERACTION_CELL_NONE"], 2),
      wait(2, 0, [
        ["SPRITE_RELEASE", [[-1]], 3],
        ["DEFAULT", null, 4],
      ]),
      act(3, "END", [1], null),
      act(4, "END", [0], null),
    ]);
    const w = begin(s);
    w.session.do({
      type: "tutorialClick",
      event: { code: "CELL_RELEASE", cell: 42 },
    });
    expect(tutorial(w)?.waiting).toBe(2);
    w.session.do({
      type: "tutorialClick",
      event: { code: "SPRITE_RELEASE", spriteId: -1 },
    });
    expect(w.sent()).toEqual(["TV1|28|1"]);
  });

  it("a script that cannot be read warns and answers TV0", () => {
    const w = enterWorld();
    w.emit("TC30|7001010000");
    w.session.do({
      type: "tutorialStart",
      key: KEY,
      script: null,
      errorText: "No es posible activar el modo guía.",
    });
    expect(w.sent()).toEqual(["TV0|28|1"]);
    expect(tutorial(w)).toBeNull();
    const last = w.session.getState().chat.lines.at(-1);
    expect(last?.parts).toEqual([
      { t: "text", v: "No es posible activar el modo guía." },
    ]);
  });

  it("cancel runs the exit bloc when it exists and TV0 otherwise", () => {
    const withExit = script(
      [
        wait(1, 0, [["TIMEOUT", null, 2]]),
        act(2, "END", [1], null),
        act(9, "END", [4], null),
      ],
      { rootExitBlocId: 9 },
    );
    const w = begin(withExit);
    w.session.do({ type: "tutorialCancel" });
    expect(w.sent()).toEqual(["TV4|28|1"]);

    // La ruleta apunta a un bloque de salida 10000 que no existe: `TV0`.
    const w2 = begin({ ...ROULETTE, rootExitBlocId: 10000 });
    w2.session.do({ type: "tutorialCancel" });
    // Cancelado a medio camino: celda final y dirección del último paso.
    expect(w2.sent()).toEqual(["TV0|70|3"]);
  });

  it("CenterText and the banner timer come from UI_OPEN and UI_EXEC_FUNCTION", () => {
    const s = script([
      act(
        1,
        "UI_OPEN",
        ["CenterText", { background: true, timer: 3000, text: "Tofu smash" }],
        2,
      ),
      act(2, "UI_EXEC_FUNCTION", ["Banner", "startTimer", [5]], 3),
      wait(3, 0, [["TIMEOUT", null, 4]]),
      act(4, "END", [0], null),
    ]);
    const w = begin(s);
    const now = w.clock.now();
    expect(tutorial(w)?.centerText).toEqual({
      text: "Tofu smash",
      background: true,
      until: now + 3000,
    });
    expect(tutorial(w)?.chrono).toEqual({ startedAt: now, durationMs: 5000 });
  });
});

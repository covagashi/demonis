import {
  createInitialState,
  EMPTY_LANG,
  type Intent,
  type IntentResult,
  type SessionState,
} from "@dc/game-core";
import type { WorldEvent, WorldEventName } from "@dc/world";
import { describe, expect, it, vi } from "vitest";

import { attachWorldInput } from "../src/renderer/world/WorldInput";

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
  run: (intent: Intent) => IntentResult = () => ({ ok: true }),
  state: SessionState | null = null,
  ignoreFastClicks?: boolean,
) {
  const handlers = new Map<WorldEventName, (e: WorldEvent) => void>();
  const flashCells = vi.fn();
  const intents: Intent[] = [];
  const handle = attachWorldInput({
    view: {
      on(name, cb) {
        handlers.set(name, cb);
        return () => handlers.delete(name);
      },
      flashCells,
    },
    getState: () => state,
    getLang: () => EMPTY_LANG,
    run: (intent) => {
      intents.push(intent);
      return run(intent);
    },
    openMenu: vi.fn(),
    warn: vi.fn(),
    ...(ignoreFastClicks === undefined
      ? {}
      : { getIgnoreFastClicks: () => ignoreFastClicks }),
  });
  return { handlers, flashCells, intents, handle };
}

const groupState = {
  actors: new Map([
    [5, { id: 5, kind: "monsterGroup" }],
    [6, { id: 6, kind: "player" }],
  ]),
} as unknown as SessionState;

describe("WorldInput", () => {
  it("WorldInput: left click on a cell sends moveTo, other buttons do nothing", () => {
    const { handlers, intents } = setup();
    handlers.get("cellClick")?.(event({ cellId: 42 }));
    handlers.get("cellClick")?.(event({ cellId: 43, button: 2 }));
    expect(intents).toEqual([{ type: "moveTo", cell: 42 }]);
  });

  it("ignoreFastClicks off lets moveTo skip the 800 ms guard", () => {
    const off = setup(undefined, null, false);
    off.handlers.get("cellClick")?.(event({ cellId: 42 }));
    expect(off.intents).toEqual([
      { type: "moveTo", cell: 42, allowFast: true },
    ]);
    const on = setup(undefined, null, true);
    on.handlers.get("cellClick")?.(event({ cellId: 42 }));
    expect(on.intents).toEqual([{ type: "moveTo", cell: 42 }]);
  });

  it("WorldInput: left click on an edge bar sends edgeGo (sprint 29, T8)", () => {
    const { handlers, intents } = setup();
    handlers.get("edgeClick")?.(event({ dir: "top" }));
    handlers.get("edgeClick")?.(event({ dir: "left", button: 2 }));
    handlers.get("edgeClick")?.(event({}));
    expect(intents).toEqual([{ type: "edgeGo", dir: "top" }]);
  });

  it("WorldInput: left click on a monster group attacks it, other actors do nothing", () => {
    const { handlers, intents } = setup(() => ({ ok: true }), groupState);
    handlers.get("actorClick")?.(event({ actorId: 5 }));
    handlers.get("actorClick")?.(event({ actorId: 6 }));
    handlers.get("actorClick")?.(event({ actorId: 5, button: 2 }));
    expect(intents).toEqual([{ type: "attackGroup", groupId: 5 }]);
  });

  it("WorldInput: right click on an actor asks for its context menu", () => {
    const handlers = new Map<WorldEventName, (e: WorldEvent) => void>();
    const openActorMenu = vi.fn();
    attachWorldInput({
      view: {
        on(name, cb) {
          handlers.set(name, cb);
          return () => handlers.delete(name);
        },
        flashCells: vi.fn(),
      },
      getState: () => groupState,
      getLang: () => EMPTY_LANG,
      run: () => ({ ok: true }),
      openMenu: vi.fn(),
      openActorMenu,
      warn: vi.fn(),
    });
    handlers.get("actorClick")?.(event({ actorId: 6, button: 2 }));
    handlers.get("actorClick")?.(event({ actorId: 6, button: 0 }));
    expect(openActorMenu).toHaveBeenCalledTimes(1);
    expect(openActorMenu).toHaveBeenCalledWith(6, { x: 5, y: 6 });
  });

  it("WorldInput: left click on an npc opens its menu, double click talks", () => {
    const handlers = new Map<WorldEventName, (e: WorldEvent) => void>();
    const openActorMenu = vi.fn();
    const talkToNpc = vi.fn(() => true);
    let t = 1000;
    attachWorldInput({
      view: {
        on(name, cb) {
          handlers.set(name, cb);
          return () => handlers.delete(name);
        },
        flashCells: vi.fn(),
      },
      getState: () =>
        ({
          actors: new Map([[-3, { id: -3, kind: "npc" }]]),
        }) as unknown as SessionState,
      getLang: () => EMPTY_LANG,
      run: () => ({ ok: true }),
      openMenu: vi.fn(),
      openActorMenu,
      talkToNpc,
      now: () => t,
      warn: vi.fn(),
    });
    const click = handlers.get("actorClick");
    click?.(event({ actorId: -3 }));
    expect(openActorMenu).toHaveBeenCalledTimes(1);
    t += 200;
    click?.(event({ actorId: -3 }));
    expect(talkToNpc).toHaveBeenCalledWith(-3);
    expect(openActorMenu).toHaveBeenCalledTimes(1);
    // Fuera de ventana vuelve a ser un clic simple.
    t += 1000;
    click?.(event({ actorId: -3 }));
    expect(openActorMenu).toHaveBeenCalledTimes(2);
  });

  it("WorldInput: an object without lang data counts as a cell click", () => {
    const { handlers, intents } = setup(
      () => ({ ok: true }),
      createInitialState("h1"),
    );
    handlers.get("objectClick")?.(event({ cellId: 297 }));
    expect(intents).toEqual([{ type: "moveTo", cell: 297 }]);
  });

  it("WorldInput: key A asks for the trigger cells and flashes them", () => {
    const { handle, flashCells, intents } = setup(() => ({
      ok: true,
      cells: [22, 193],
    }));
    const key = {
      ctrlKey: false,
      altKey: false,
      metaKey: false,
      shiftKey: false,
    };
    expect(handle.keyDown({ key: "a", ...key })).toBe(true);
    expect(intents).toEqual([{ type: "showTriggers" }]);
    expect(flashCells).toHaveBeenCalledWith([22, 193], "trigger");
    // Con modificador, o refusado, no hace nada.
    expect(handle.keyDown({ key: "a", ...key, ctrlKey: true })).toBe(false);
    expect(handle.keyDown({ key: "b", ...key })).toBe(false);
    expect(intents).toHaveLength(1);
  });

  it("WorldInput: dispose removes the subscriptions", () => {
    const { handlers, handle } = setup();
    // Sprint 18 (T5): además de los tres clics, `cellHover`, `actorHover` y `dragDrop` de la pelea.
    // Sprint 29 (T8): y `edgeClick` de las barras de borde.
    expect(handlers.size).toBe(7);
    handle.dispose();
    expect(handlers.size).toBe(0);
  });
});
